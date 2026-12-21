// Package migration applies versioned SQL to the application's PostgreSQL database.
package migration

import (
	"context"
	"database/sql"
	"embed"
	"fmt"
	"os"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	"github.com/pressly/goose/v3/lock"
)

//go:embed *.sql
var migrations embed.FS

func openDatabase(url string) (*sql.DB, error) {
	cfg, err := pgx.ParseConfig(url)
	if err != nil {
		// The parser's error can include credentials from the connection string.
		return nil, fmt.Errorf("migration - PG_URL: %w", os.ErrInvalid)
	}

	return stdlib.OpenDB(*cfg), nil
}

// Up serializes concurrent deployments and applies pending versions.
func Up(ctx context.Context, url string) (int64, error) {
	db, err := openDatabase(url)
	if err != nil {
		return 0, err
	}

	defer db.Close()

	locker, err := lock.NewPostgresSessionLocker()
	if err != nil {
		return 0, fmt.Errorf("migration - session locker: %w", err)
	}

	provider, err := goose.NewProvider(goose.DialectPostgres, db, migrations, goose.WithSessionLocker(locker))
	if err != nil {
		return 0, fmt.Errorf("migration - provider: %w", err)
	}

	if _, err = provider.Up(ctx); err != nil {
		return 0, fmt.Errorf("migration - up: %w", err)
	}

	version, err := provider.GetDBVersion(ctx)
	if err != nil {
		return 0, fmt.Errorf("migration - version: %w", err)
	}

	return version, nil
}
