package config

import (
	"fmt"
	"os"
	"time"

	"github.com/caarlos0/env/v11"
)

type (
	// Config -.
	Config struct {
		Bloom            Bloom
		Redis            redis
		App              app
		TranslationProxy string `env:"TRANSLATION_PROXY" envDefault:"http://127.0.0.1:7897"`
		HTTP             http
		Log              log
		PG               pg
		GRPC             grpc
		JWT              jwt
		Metrics          metrics
		Swagger          swagger
		Tracing          tracing
	}

	// App -.
	app struct {
		Name    string `env:"APP_NAME" envDefault:"go-clean-template"`
		Version string `env:"APP_VERSION" envDefault:"1.0.0"`
	}

	// HTTP -.
	http struct {
		Port    string `env:"HTTP_PORT" envDefault:"8080"`
		GinMode string `env:"GIN_MODE" envDefault:"debug"`
	}

	// Log -.
	log struct {
		Level string `env:"LOG_LEVEL" envDefault:"debug"`
	}

	Bloom struct {
		Capacity    int64   `env:"USERNAME_BLOOM_EXPECTED_INSERTIONS" envDefault:"100000000"`
		Probability float64 `env:"USERNAME_BLOOM_FPP" envDefault:"0.001"`
		Generations int     `env:"USERNAME_BLOOM_MAX_GENERATIONS" envDefault:"64"`
	}
	redis struct {
		Address  string        `env:"REDIS_ADDR" envDefault:"127.0.0.1:6379"`
		Password string        `env:"REDIS_PASSWORD"`
		TTL      time.Duration `env:"REDIS_CACHE_TTL" envDefault:"5m"`
	}
	// PG -.
	pg struct {
		PoolMax int    `env:"PG_POOL_MAX" envDefault:"2"`
		URL     string `env:"PG_URL" envDefault:"postgres://user:myAwEsOm3pa55%40w0rd@localhost:5432/db"`
	}

	// GRPC -.
	grpc struct {
		Port string `env:"GRPC_PORT" envDefault:"8081"`
	}

	// JWT -.
	jwt struct {
		Secret      string        `env:"JWT_SECRET" envDefault:"your-secret-key-change-in-production"`
		TokenExpiry time.Duration `env:"JWT_TOKEN_EXPIRY" envDefault:"15m"`
	}

	// Metrics -.
	metrics struct {
		Enabled bool `env:"METRICS_ENABLED" envDefault:"true"`
	}

	// Swagger -.
	swagger struct {
		Enabled bool `env:"SWAGGER_ENABLED" envDefault:"false"`
	}

	// Tracing -.
	tracing struct {
		Enabled      bool    `env:"TRACING_ENABLED" envDefault:"false"`
		OTLPEndpoint string  `env:"TRACING_OTLP_ENDPOINT" envDefault:"localhost:4317"`
		OTLPInsecure bool    `env:"TRACING_OTLP_INSECURE" envDefault:"true"`
		SampleRate   float64 `env:"TRACING_SAMPLE_RATE" envDefault:"0.1"`
	}
)

// NewConfig returns app config.
func NewConfig() (*Config, error) {
	cfg := &Config{}
	if err := env.Parse(cfg); err != nil {
		return nil, fmt.Errorf("config error: %w", err)
	}

	if cfg.Redis.TTL <= 0 {
		return nil, fmt.Errorf("REDIS_CACHE_TTL: %w", os.ErrInvalid)
	}

	return cfg, nil
}
