package entity_test

import (
	"encoding/json"
	"testing"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/stretchr/testify/require"
)

func TestProviderValidation(t *testing.T) {
	t.Parallel()

	const origin = "https://console.example"

	p := entity.Provider{ID: "test_id-1", Name: "team", ConfigurationURL: "https://login.example/tenant" + entity.DiscoveryPath, ClientID: "web", Secret: "sensitive", Scopes: []string{"openid"}, Dynamic: true}
	require.True(t, p.Valid(origin))
	data, err := json.Marshal(p)
	require.NoError(t, err)
	require.NotContains(t, string(data), p.Secret)

	for _, id := range []string{"", "../", "a.b", "中文", "name space"} {
		require.False(t, entity.ValidProviderID(id))
	}

	for _, s := range []string{"http://example.org", "https://x@y", "https://host?z", "https://host#x", "https://"} {
		bad := p
		bad.ConfigurationURL = s + entity.DiscoveryPath
		require.False(t, bad.Valid(origin))
	}

	p.Dynamic = false
	p.RedirectURI = "https://evil.example/oidc/callback/test_id-1"
	require.False(t, p.Valid(origin))
	p.RedirectURI = p.Callback(origin)
	require.True(t, p.Valid(origin))
	p.Scopes = []string{"profile"}
	require.False(t, p.Valid(origin))
}
