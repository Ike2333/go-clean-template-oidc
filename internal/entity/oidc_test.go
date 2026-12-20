package entity_test

import (
	"testing"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/stretchr/testify/require"
)

func TestLogoutCallbacks(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name      string
		callbacks []string
		valid     bool
	}{
		{"optional", nil, true},
		{"clear", []string{}, true},
		{"absolute", []string{"https://app.example.org/logout"}, true},
		{"wildcard", []string{"https://*.example.org/logout"}, false},
		{"duplicate", []string{"https://app.example.org", "https://app.example.org"}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			client := entity.OIDCClient{ID: "portal", Redirects: []string{"https://app.example.org/callback"}, LogoutRedirects: tc.callbacks}
			require.Equal(t, tc.valid, client.Valid(false))
		})
	}
}
