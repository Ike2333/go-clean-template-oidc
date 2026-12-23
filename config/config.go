package config

import (
	"encoding/base64"
	"fmt"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/caarlos0/env/v11"
)

type (
	// Config -.
	Config struct {
		OIDC             OIDC
		Media            Media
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

	OIDC struct {
		ProviderKey string            `env:"OIDC_PROVIDER_KEY"`
		Admin       string            `env:"HYDRA_ADMIN_URL" envDefault:"http://127.0.0.1:4445"`
		Issuer      string            `env:"HYDRA_ISSUER" envDefault:"https://web.127.0.0.1.nip.io:5173"`
		DevMode     bool              `env:"HYDRA_DEV_MODE" envDefault:"false"`
		Remember    time.Duration     `env:"OIDC_REMEMBER_FOR" envDefault:"8h"`
		Mappings    map[string]string `env:"OIDC_ROLE_GROUP_MAPPINGS" envSeparator:";" envKeyValSeparator:"=" envDefault:"role_admin=consoleAdmin"`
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

	Media struct {
		Endpoint        string        `env:"S3_ENDPOINT" envDefault:"http://127.0.0.1:9000"`
		PresignEndpoint string        `env:"S3_PRESIGN_ENDPOINT"`
		Region          string        `env:"S3_REGION" envDefault:"us-east-1"`
		AccessKey       string        `env:"S3_ACCESS_KEY" envDefault:"admin"`
		SecretKey       string        `env:"S3_SECRET_KEY" envDefault:"password"`
		Bucket          string        `env:"S3_BUCKET" envDefault:"bms"`
		Origins         []string      `env:"S3_CORS_ALLOWED_ORIGINS" envDefault:"http://localhost:5173,http://127.0.0.1:5173,https://localhost:5173,https://127.0.0.1:5173,https://web.127.0.0.1.nip.io:5173"`
		AvatarTTL       time.Duration `env:"S3_AVATAR_PRESIGN_TTL" envDefault:"5m"`
		LogoTTL         time.Duration `env:"S3_LOGO_PRESIGN_TTL" envDefault:"10m"`
		Grace           time.Duration `env:"S3_UPLOAD_CLEANUP_GRACE" envDefault:"1m"`
		MaxSize         int64         `env:"S3_MAX_UPLOAD_SIZE" envDefault:"1048576"`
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
		OTLPEndpoint string  `env:"TRACING_OTLP_ENDPOINT" envDefault:"localhost:5081"`
		OTLPInsecure bool    `env:"TRACING_OTLP_INSECURE" envDefault:"true"`
		OTLPUsername string  `env:"TRACING_OTLP_USERNAME"`
		OTLPPassword string  `env:"TRACING_OTLP_PASSWORD"`
		SampleRate   float64 `env:"TRACING_SAMPLE_RATE" envDefault:"0.1"`
	}
)

// MigrationURL reads only the database connection settings for the standalone migrator.
func MigrationURL() (string, error) {
	settings, err := env.ParseAs[pg]()
	if err != nil {
		return "", fmt.Errorf("database configuration: %w", err)
	}

	return settings.URL, nil
}

// NewConfig returns app config.
func NewConfig() (*Config, error) {
	cfg := &Config{}
	if err := env.Parse(cfg); err != nil {
		return nil, fmt.Errorf("config error: %w", err)
	}

	if strings.TrimSpace(cfg.App.Name) == "" {
		return nil, fmt.Errorf("APP_NAME: %w", os.ErrInvalid)
	}

	if !cfg.OIDC.valid() {
		return nil, fmt.Errorf("OIDC configuration: %w", os.ErrInvalid)
	}

	if cfg.Redis.TTL <= 0 {
		return nil, fmt.Errorf("REDIS_CACHE_TTL: %w", os.ErrInvalid)
	}

	if err := cfg.Media.validate(); err != nil {
		return nil, err
	}

	if !cfg.Tracing.valid() {
		return nil, fmt.Errorf("tracing configuration: %w", os.ErrInvalid)
	}

	return cfg, nil
}

func (m *Media) PublicBase() string {
	endpoint := m.PresignEndpoint
	if endpoint == "" {
		endpoint = m.Endpoint
	}

	return strings.TrimRight(endpoint, "/") + "/" + m.Bucket
}

func (m *Media) validate() error {
	const maxTTL = 7 * 24 * time.Hour
	for _, ttl := range []time.Duration{m.AvatarTTL, m.LogoTTL} {
		if ttl < time.Second || ttl > maxTTL || ttl%time.Second != 0 {
			return fmt.Errorf("S3 presign TTL: %w", os.ErrInvalid)
		}
	}

	if m.Grace < 0 || m.MaxSize <= 0 || m.Bucket == "" || strings.ContainsAny(m.Bucket, "/?#*") {
		return fmt.Errorf("S3 upload settings: %w", os.ErrInvalid)
	}

	return m.validateEndpoints()
}

func (m *Media) validateEndpoints() error {
	for _, endpoint := range []string{m.Endpoint, m.PublicBase()} {
		if !validEndpoint(endpoint) {
			return fmt.Errorf("s3 endpoint: %w", os.ErrInvalid)
		}
	}

	return nil
}

func validEndpoint(endpoint string) bool {
	parsed, err := url.Parse(endpoint)

	return err == nil && parsed.Host != "" && (parsed.Scheme == "http" || parsed.Scheme == "https") && parsed.User == nil && parsed.RawQuery == "" && parsed.Fragment == ""
}

func (o *OIDC) valid() bool {
	if !o.DevMode && !strings.HasPrefix(o.Issuer, "https://") {
		return false
	}

	if strings.HasSuffix(o.Issuer, "/") || !validEndpoint(o.Issuer) || !validEndpoint(o.Admin) || o.Remember < time.Second {
		return false
	}

	for role, group := range o.Mappings {
		if strings.TrimSpace(role) == "" || strings.TrimSpace(group) == "" {
			return false
		}
	}

	return true
}

// Headers builds the OTLP metadata for OpenObserve's default organization and stream.
func (t *tracing) Headers() map[string]string {
	if t.OTLPUsername == "" || t.OTLPPassword == "" {
		return nil
	}

	credentials := t.OTLPUsername + ":" + t.OTLPPassword

	return map[string]string{
		"organization":  "default",
		"stream-name":   "default",
		"authorization": "Basic " + base64.StdEncoding.EncodeToString([]byte(credentials)),
	}
}

func (t *tracing) valid() bool {
	return (t.OTLPUsername == "") == (t.OTLPPassword == "")
}
