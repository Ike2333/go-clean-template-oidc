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
		{"local subdomain", []string{"http://rustfs-console.docker.localhost/logout"}, true},
		{"loopback", []string{"http://127.0.0.2:8080/logout", "http://[::1]/logout"}, true},
		{"private network", []string{"http://192.168.1.20/logout"}, false},
		{"wildcard", []string{"https://*.example.org/logout"}, false},
		{"duplicate", []string{"https://app.example.org", "https://app.example.org"}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			client := entity.OIDCClient{ID: "portal", Redirects: []string{"https://app.example.org/callback"}, LogoutRedirects: tc.callbacks}
			require.Equal(t, tc.valid, client.Valid(false, false))
		})
	}
}

func TestDevelopmentCallbacks(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		uri   string
		valid bool
	}{
		{"http://192.168.1.20:8080/callback", true},
		{"http://app.example.org/callback", true},
		{"http://app.127.0.0.1.nip.io/callback", true},
		{"ftp://app.example.org/callback", false},
		{"http:///callback", false},
		{"http://user@app.example.org/callback", false},
		{"http://app.example.org:0/callback", false},
		{"http://app.example.org:65536/callback", false},
		{"http://*.example.org/callback", false},
		{"http://app.example.org/callback#fragment", false},
	} {
		t.Run(tc.uri, func(t *testing.T) {
			t.Parallel()

			c := entity.OIDCClient{ID: "portal", Redirects: []string{tc.uri}}
			require.Equal(t, tc.valid, c.Valid(false, true))

			c.Redirects = []string{"https://app.example.org/callback"}
			c.LogoutRedirects = []string{tc.uri}
			require.Equal(t, tc.valid, c.Valid(false, true))
		})
	}
}
