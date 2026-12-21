package integration_test

import (
	"os"
	"testing"

	"github.com/evrone/go-clean-template/internal/repo/persistent/migration"
	"github.com/evrone/go-clean-template/internal/repo/persistent/model"
	"github.com/evrone/go-clean-template/pkg/postgres"
	"github.com/stretchr/testify/require"
)

func TestComposeSchema(t *testing.T) {
	url := os.Getenv("PG_URL")
	pg, err := postgres.New(url)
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

	version, err := migration.Up(ctx, url)
	require.NoError(t, err)
	require.Equal(t, before[len(before)-1], version)
	require.NoError(t, pg.DB.WithContext(ctx).Raw(versions).Scan(&after).Error)
	require.Equal(t, before, after)
}
