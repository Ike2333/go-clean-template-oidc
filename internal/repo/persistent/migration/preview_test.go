package migration

import (
	"strings"
	"testing"
	"testing/fstest"

	"github.com/pressly/goose/v3"
	"github.com/pressly/goose/v3/database"
	"github.com/stretchr/testify/require"
)

func snapshot(t *testing.T, versions ...int64) *versionSnapshot {
	t.Helper()

	store, err := database.NewStore(database.DialectPostgres, goose.DefaultTablename)
	require.NoError(t, err)

	state := &versionSnapshot{Store: store, exists: len(versions) > 0}
	for _, version := range versions {
		state.rows = append(state.rows, &database.ListMigrationsResult{Version: version, IsApplied: true})
	}

	return state
}

func TestPreviewPending(t *testing.T) {
	t.Parallel()

	files := fstest.MapFS{
		"001_first.sql": {Data: []byte("-- +goose Up\nCREATE TABLE example(id int);\n")},
		"003_index.sql": {Data: []byte("-- +goose NO TRANSACTION\n-- +goose Up\nCREATE INDEX CONCURRENTLY example_id ON example(id);\n")},
		"002_function.sql": {Data: []byte(`-- +goose Up
-- +goose StatementBegin
CREATE FUNCTION example_fn() RETURNS text AS $$
BEGIN
  RETURN '$1; text';
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd
-- +goose Down
DROP FUNCTION example_fn();
`)},
	}

	var out strings.Builder
	require.NoError(t, preview(t.Context(), files, snapshot(t, 1, 0), &out))
	text := out.String()
	require.NotContains(t, text, "CREATE TABLE")
	require.NotContains(t, text, "DROP FUNCTION")
	require.NotContains(t, text, "+goose")
	require.Contains(t, text, "RETURN '$1; text';")
	require.Contains(t, text, "-- Version 2: 002_function.sql")
	require.Contains(t, text, "-- Version 3: 003_index.sql")
	require.Contains(t, text, "VALUES (2, true);\nCOMMIT;\nCREATE INDEX CONCURRENTLY")
	require.Contains(t, text, "VALUES (3, true);")
	require.Equal(t, 1, strings.Count(text, "BEGIN;"))
	require.Equal(t, 1, strings.Count(text, "COMMIT;"))
}

func TestPreviewNoPartialOutput(t *testing.T) {
	t.Parallel()

	files := fstest.MapFS{
		"001_first.sql":  {Data: []byte("-- +goose Up\nSELECT 1;\n")},
		"002_broken.sql": {Data: []byte("SELECT 2;\n")},
	}

	var out strings.Builder
	require.Error(t, preview(t.Context(), files, snapshot(t), &out))
	require.Empty(t, out.String())

	// A missing older version must fail the same way as a regular Goose upgrade.
	require.Error(t, preview(t.Context(), files, snapshot(t, 2, 0), &out))
	require.Empty(t, out.String())
}
