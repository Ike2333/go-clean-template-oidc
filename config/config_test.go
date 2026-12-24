package config

import (
	"testing"
	"time"

	"github.com/caarlos0/env/v11"
	"github.com/stretchr/testify/require"
)

func TestTranslationProxyDefault(t *testing.T) {
	t.Parallel()

	cfg, err := env.ParseAsWithOptions[Config](env.Options{Environment: map[string]string{}})
	require.NoError(t, err)
	require.Empty(t, cfg.TranslationProxy)
}

func TestOIDCIssuer(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name, issuer        string
		normal, development bool
	}{
		{"https", "https://login.example.org", true, true},
		{"https ip port", "https://192.168.3.186:5173", true, true},
		{"http loopback", "http://127.0.0.1:4444", false, true},
		{"http domain", "http://login.example.org", false, true},
		{"empty", "", false, false},
		{"missing scheme", "login.example.org", false, false},
		{"unsupported scheme", "ftp://login.example.org", false, false},
		{"missing host", "http:///issuer", false, false},
		{"trailing slash", "http://localhost:4444/", false, false},
		{"credentials", "http://user@localhost:4444", false, false},
		{"query", "http://localhost:4444?x=1", false, false},
		{"fragment", "http://localhost:4444#fragment", false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			cfg := OIDC{Issuer: tc.issuer, Admin: "http://127.0.0.1:4445", Remember: time.Hour}
			require.Equal(t, tc.normal, cfg.valid(), "default mode")

			cfg.DevMode = true
			require.Equal(t, tc.development, cfg.valid(), "development mode")
		})
	}
}

func TestMediaPresignPathEndpoint(t *testing.T) {
	t.Parallel()

	cfg := Media{
		Endpoint:        "http://rustfs:9000",
		PresignEndpoint: "https://192.168.3.186:5173/s3",
		Bucket:          "bms",
		AvatarTTL:       5 * time.Minute,
		LogoTTL:         10 * time.Minute,
		Grace:           time.Minute,
		MaxSize:         1024,
	}
	require.NoError(t, cfg.validate())
	require.Equal(t, "https://192.168.3.186:5173/s3/bms", cfg.PublicBase())
}

func TestOTLPHeaders(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name, user, password string
		valid                bool
	}{
		{"anonymous", "", "", true},
		{"username only", "alice", "", false},
		{"password only", "", "token", false},
		{"authenticated", "alice", "token", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			cfg := tracing{OTLPUsername: tc.user, OTLPPassword: tc.password}
			require.Equal(t, tc.valid, cfg.valid())

			if !tc.valid || tc.user == "" {
				require.Nil(t, cfg.Headers())

				return
			}

			require.Equal(t, map[string]string{
				"authorization": "Basic YWxpY2U6dG9rZW4=",
				"organization":  "default",
				"stream-name":   "default",
			}, cfg.Headers())
		})
	}
}
