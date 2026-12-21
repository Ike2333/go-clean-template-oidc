package federation

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/go-jose/go-jose/v4"
	"github.com/golang-jwt/jwt/v5"
	"github.com/stretchr/testify/require"
	"golang.org/x/oauth2"
)

func identityServer(t *testing.T) *httptest.Server {
	t.Helper()

	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	require.NoError(t, err)

	server := httptest.NewUnstartedServer(nil)
	server.Config.Handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		var reply any

		switch r.URL.Path {
		case entity.DiscoveryPath:
			reply = map[string]any{"issuer": server.URL + "/", "authorization_endpoint": server.URL + "/auth", "token_endpoint": server.URL + "/token", "jwks_uri": server.URL + "/keys", "id_token_signing_alg_values_supported": []string{"ES256"}}
		case "/keys":
			reply = jose.JSONWebKeySet{Keys: []jose.JSONWebKey{{Key: &key.PublicKey}}}
		case "/token":
			code := r.PostFormValue("code")
			if r.PostFormValue("code_verifier") != "" {
				reply = map[string]any{"access_token": "fixture", "id_token": signedID(t, key, server.URL+"/", code)}
			}
		default:
			http.NotFound(w, r)

			return
		}

		if err := json.NewEncoder(w).Encode(reply); err != nil {
			t.Error(err)
		}
	})
	server.StartTLS()
	t.Cleanup(server.Close)

	return server
}

func signedID(t *testing.T, key *ecdsa.PrivateKey, issuer, code string) string {
	t.Helper()

	claims := idClaims(issuer, code)
	if code == "wrong-key" {
		other, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
		if err != nil {
			t.Error(err)

			return ""
		}

		key = other
	}

	token, err := jwt.NewWithClaims(jwt.SigningMethodES256, claims).SignedString(key)
	if err != nil {
		t.Error(err)
	}

	return token
}

func TestCodeExchange(t *testing.T) {
	t.Parallel()
	server := identityServer(t)
	c := &Client{http: server.Client()}
	ctx := t.Context()
	p := &entity.Provider{ConfigurationURL: server.URL + entity.DiscoveryPath, ClientID: "web", Scopes: []string{"openid"}, Audiences: []string{"api"}, RedirectURI: "https://console.example/oidc/callback/test"}
	attempt := &entity.SignIn{Nonce: "expected"}
	raw, err := c.Start(ctx, p, "state", attempt)
	require.NoError(t, err)
	u, err := url.Parse(raw)
	require.NoError(t, err)

	q := u.Query()
	require.Equal(t, "state", q.Get("state"))
	require.Equal(t, attempt.Nonce, q.Get("nonce"))
	require.Equal(t, "S256", q.Get("code_challenge_method"))
	require.Equal(t, oauth2.S256ChallengeFromVerifier(attempt.Verifier), q.Get("code_challenge"))
	identity, err := c.Exchange(ctx, p, "valid", attempt)
	require.NoError(t, err)
	require.Equal(t, &entity.Identity{Issuer: server.URL + "/", Subject: "user"}, identity)

	for _, code := range []string{"wrong-audience", "untrusted", "wrong-party", "wrong-nonce", "wrong-issuer", "expired", "missing-sub", "wrong-key"} {
		identity, err = c.Exchange(ctx, p, code, attempt)
		require.ErrorIs(t, err, entity.ErrInvalidCredentials, code)
		require.Nil(t, identity)
	}
}

func idClaims(issuer, code string) jwt.MapClaims {
	claims := jwt.MapClaims{"iss": issuer, "sub": "user", "aud": []string{"web", "api"}, "nonce": "expected", "iat": time.Now().Unix(), "exp": time.Now().Add(time.Minute).Unix()}

	switch code {
	case "wrong-audience":
		claims["aud"] = "api"
	case "untrusted":
		claims["aud"] = []string{"web", "other"}
	case "wrong-party":
		claims["azp"] = "mobile"
	case "wrong-nonce":
		claims["nonce"] = "different"
	case "wrong-issuer":
		claims["iss"] = "https://other.example"
	case "expired":
		claims["exp"] = time.Now().Add(-time.Minute).Unix()
	case "missing-sub":
		delete(claims, "sub")
	}

	return claims
}
