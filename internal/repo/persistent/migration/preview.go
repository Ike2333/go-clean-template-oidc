package migration

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"strings"

	"github.com/pressly/goose/v3"
	"github.com/pressly/goose/v3/database"
)

// DryRun reads the target's version history. Only the in-memory recorder receives migration SQL.
func DryRun(ctx context.Context, url string, out io.Writer) error {
	db, err := openDatabase(url)
	if err != nil {
		return err
	}
	defer db.Close()

	versions, err := readVersions(ctx, db)
	if err != nil {
		return fmt.Errorf("migration - read versions: %w", err)
	}

	return preview(ctx, migrations, versions, out)
}

type versionSnapshot struct {
	database.Store
	exists bool
	rows   []*database.ListMigrationsResult
}

func readVersions(ctx context.Context, db *sql.DB) (*versionSnapshot, error) {
	store, err := database.NewStore(database.DialectPostgres, goose.DefaultTablename)
	if err != nil {
		return nil, err
	}

	pg, ok := store.(database.StoreExtender)
	if !ok {
		return nil, fmt.Errorf("migration - check version table: %w", errors.ErrUnsupported)
	}

	tx, err := db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true, Isolation: sql.LevelRepeatableRead})
	if err != nil {
		return nil, err
	}

	exists, err := pg.TableExists(ctx, tx)

	snapshot := &versionSnapshot{Store: store, exists: exists}
	if err == nil && exists {
		snapshot.rows, err = store.ListMigrations(ctx, tx)
	}

	return snapshot, errors.Join(err, tx.Rollback())
}

func (s *versionSnapshot) TableExists(context.Context, database.DBTxConn) (bool, error) {
	return s.exists, nil
}

func (s *versionSnapshot) ListMigrations(context.Context, database.DBTxConn) ([]*database.ListMigrationsResult, error) {
	return s.rows, nil
}

// Keep Goose's simulated version table in sync, including its initial version zero.
func (s *versionSnapshot) Insert(ctx context.Context, db database.DBTxConn, req database.InsertRequest) error {
	if err := s.Store.Insert(ctx, db, req); err != nil {
		return err
	}

	s.exists = true
	s.rows = append([]*database.ListMigrationsResult{{Version: req.Version, IsApplied: true}}, s.rows...)

	return nil
}

func (s *versionSnapshot) GetLatestVersion(context.Context, database.DBTxConn) (int64, error) {
	var latest int64
	for _, row := range s.rows {
		latest = max(latest, row.Version)
	}

	return latest, nil
}

func preview(ctx context.Context, files fs.FS, versions *versionSnapshot, out io.Writer) error {
	recorder := &sqlRecorder{}

	db := sql.OpenDB(recorder)
	defer db.Close()

	provider, err := goose.NewProvider(goose.DialectCustom, db, files, goose.WithStore(versions))
	if err != nil {
		return fmt.Errorf("migration - preview provider: %w", err)
	}

	results, err := provider.Up(ctx)
	if err != nil {
		return fmt.Errorf("migration - preview: %w", err)
	}

	var header strings.Builder
	if len(results) == 0 {
		header.WriteString("-- No pending migrations.\n")
	}

	for _, result := range results {
		fmt.Fprintf(&header, "-- Version %d: %s\n", result.Source.Version, result.Source.Path)
	}

	if _, err = io.WriteString(out, header.String()+recorder.sql.String()); err != nil {
		return fmt.Errorf("migration - write preview: %w", err)
	}

	return nil
}
