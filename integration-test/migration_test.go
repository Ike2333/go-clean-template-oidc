package integration_test

import (
	"net/url"
	"os"
	"strings"
	"testing"

	"github.com/evrone/go-clean-template/internal/repo/persistent/migration"
	"github.com/evrone/go-clean-template/internal/repo/persistent/model"
	"github.com/evrone/go-clean-template/pkg/postgres"
	"github.com/stretchr/testify/require"
)

func TestComposeSchema(t *testing.T) {
	dsn := os.Getenv("PG_URL")
	pg, err := postgres.New(dsn)
	require.NoError(t, err)

	defer pg.Close()

	ctx := t.Context()
	for _, table := range model.All() {
		require.True(t, pg.DB.WithContext(ctx).Migrator().HasTable(table), "missing table for %T", table)
	}

	const versions = "SELECT version_id FROM goose_db_version WHERE is_applied AND version_id > 0 ORDER BY version_id"

	var before, after []int64
	require.NoError(t, pg.DB.WithContext(ctx).Raw(versions).Scan(&before).Error)
	require.NotEmpty(t, before)
	require.Equal(t, int64(1), before[0])

	var preview strings.Builder
	require.NoError(t, migration.DryRun(ctx, dsn, &preview))
	require.Equal(t, "-- No pending migrations.\n", preview.String())

	version, err := migration.Up(ctx, dsn)
	require.NoError(t, err)
	require.Equal(t, before[len(before)-1], version)
	require.NoError(t, pg.DB.WithContext(ctx).Raw(versions).Scan(&after).Error)
	require.Equal(t, before, after)
}

func TestPreviewFreshDatabase(t *testing.T) {
	ctx := t.Context()
	dsn := os.Getenv("PG_URL")
	pg, err := postgres.New(dsn)
	require.NoError(t, err)

	defer pg.Close()

	// A dedicated empty search path exercises first deployment without touching the app's tables.
	db := pg.DB.WithContext(ctx)

	require.NoError(t, db.Exec("CREATE SCHEMA preview_empty").Error)
	defer func() { require.NoError(t, db.Exec("DROP SCHEMA preview_empty RESTRICT").Error) }()

	target, err := url.Parse(dsn)
	require.NoError(t, err)

	params := target.Query()
	params.Set("search_path", "preview_empty")
	params.Set("default_transaction_read_only", "on")
	target.RawQuery = params.Encode()

	var preview strings.Builder
	require.NoError(t, migration.DryRun(ctx, target.String(), &preview))
	require.Contains(t, preview.String(), "CREATE TABLE goose_db_version")
	require.Contains(t, preview.String(), "CREATE TABLE IF NOT EXISTS sys_user")
	require.Contains(t, preview.String(), "VALUES (1, true);")
	require.NotContains(t, preview.String(), "$1")
}
