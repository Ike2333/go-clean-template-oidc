package config

import (
	"testing"

	"github.com/stretchr/testify/require"
)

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
