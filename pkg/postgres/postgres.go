// Package postgres implements postgres connection.
package postgres

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"math"
	"time"

	"github.com/exaring/otelpgx"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	gormpostgres "gorm.io/driver/postgres"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
)

const (
	_defaultMaxPoolSize  = 1
	_defaultConnAttempts = 20
	_defaultConnTimeout  = time.Second
	_defaultPingTimeout  = 5 * time.Second
)

// Postgres -.
type Postgres struct {
	maxPoolSize  int
	connAttempts int
	connTimeout  time.Duration

	sqlDB *sql.DB
	DB    *gorm.DB
	Pool  *pgxpool.Pool
}

// New -.
func New(url string, opts ...Option) (*Postgres, error) {
	pg := &Postgres{
		maxPoolSize:  _defaultMaxPoolSize,
		connAttempts: _defaultConnAttempts,
		connTimeout:  _defaultConnTimeout,
	}

	// Custom options
	for _, opt := range opts {
		opt(pg)
	}

	poolConfig, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, fmt.Errorf("postgres - NewPostgres - pgxpool.ParseConfig: %w", err)
	}

	poolConfig.MaxConns = safeIntToInt32(pg.maxPoolSize)
	poolConfig.ConnConfig.Tracer = otelpgx.NewTracer()

	pool, err := connectPool(poolConfig, pg.connAttempts, pg.connTimeout)
	if err != nil {
		return nil, err
	}

	sqlDB := stdlib.OpenDBFromPool(pool)

	gormDB, err := gorm.Open(
		gormpostgres.New(gormpostgres.Config{Conn: sqlDB}),
		&gorm.Config{
			TranslateError: true,
			Logger:         gormlogger.Default.LogMode(gormlogger.Silent),
		},
	)
	if err != nil {
		closeSQLDB(sqlDB)
		pool.Close()

		return nil, fmt.Errorf("postgres - NewPostgres - gorm.Open: %w", err)
	}

	pg.Pool = pool
	pg.sqlDB = sqlDB
	pg.DB = gormDB

	return pg, nil
}

// Close -.
func (p *Postgres) Close() {
	if p.sqlDB != nil {
		closeSQLDB(p.sqlDB)
	}

	if p.Pool != nil {
		p.Pool.Close()
	}
}

func connectPool(poolConfig *pgxpool.Config, attempts int, timeout time.Duration) (*pgxpool.Pool, error) {
	pool, err := pgxpool.NewWithConfig(context.Background(), poolConfig)
	if err != nil {
		return nil, fmt.Errorf("postgres - NewPostgres - pgxpool.NewWithConfig: %w", err)
	}

	for remaining := attempts; remaining > 0; remaining-- {
		err = pingPool(pool)
		if err == nil {
			return pool, nil
		}

		log.Printf("Postgres is trying to connect, attempts left: %d", remaining)

		time.Sleep(timeout)
	}

	pool.Close()

	return nil, fmt.Errorf("postgres - NewPostgres - connAttempts == 0: %w", err)
}

func pingPool(pool *pgxpool.Pool) error {
	pingCtx, cancel := context.WithTimeout(context.Background(), _defaultPingTimeout)
	defer cancel()

	return pool.Ping(pingCtx)
}

func closeSQLDB(sqlDB *sql.DB) {
	if err := sqlDB.Close(); err != nil {
		log.Printf("Postgres failed to close sql.DB: %v", err)
	}
}

func safeIntToInt32(v int) int32 {
	clamped := v & math.MaxInt32

	return int32(clamped)
}
