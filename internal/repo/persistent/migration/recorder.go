package migration

import (
	"context"
	"database/sql/driver"
	"errors"
	"fmt"
	"strconv"
	"strings"
)

// sqlRecorder is a single in-memory connection for Goose's SQL executor.
// It has no underlying PostgreSQL connection, including for NO TRANSACTION files.
type sqlRecorder struct {
	sql strings.Builder
}

func (r *sqlRecorder) Connect(context.Context) (driver.Conn, error) { return r, nil }
func (r *sqlRecorder) Driver() driver.Driver                        { return r }
func (r *sqlRecorder) Open(string) (driver.Conn, error)             { return r, nil }
func (r *sqlRecorder) Close() error                                 { return nil }
func (r *sqlRecorder) Prepare(string) (driver.Stmt, error)          { return nil, errors.ErrUnsupported }

func (r *sqlRecorder) Begin() (driver.Tx, error) {
	r.sql.WriteString("BEGIN;\n")

	return r, nil
}

func (r *sqlRecorder) Commit() error {
	r.sql.WriteString("COMMIT;\n")

	return nil
}

// A failed preview discards the entire buffer.
func (r *sqlRecorder) Rollback() error { return nil }

func (r *sqlRecorder) ExecContext(_ context.Context, query string, args []driver.NamedValue) (driver.Result, error) {
	// Embedded SQL comes through verbatim. Only Goose's version inserts have parameters.
	if len(args) > 0 {
		const versionArgs = 2
		if len(args) != versionArgs {
			return nil, fmt.Errorf("migration - unexpected arguments: %w", errors.ErrUnsupported)
		}

		version, versionOK := args[0].Value.(int64)

		applied, appliedOK := args[1].Value.(bool)
		if !versionOK || !appliedOK {
			return nil, fmt.Errorf("migration - version arguments: %w", errors.ErrUnsupported)
		}

		query = strings.NewReplacer("$1", strconv.FormatInt(version, 10), "$2", strconv.FormatBool(applied)).Replace(query)
	}

	statement := strings.TrimSpace(query)
	r.sql.WriteString(statement)

	if !strings.HasSuffix(statement, ";") {
		r.sql.WriteByte(';')
	}

	r.sql.WriteByte('\n')

	return driver.RowsAffected(1), nil
}
