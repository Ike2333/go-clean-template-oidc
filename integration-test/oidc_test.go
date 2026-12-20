package integration_test

import (
	"net/http"
	"strings"
	"testing"
)

func TestOIDCInteractionBoundary(t *testing.T) {
	token := registerAndLogin(t)
	for _, path := range []string{"/me/oidc/login", "/me/oidc/consent", "/me/oidc/logout", "/auth/oidc/anonymous", "/auth/oidc/logout"} {
		t.Run(path, func(t *testing.T) {
			resp, err := doAuthenticatedRequest(t.Context(), http.MethodPost, basePathV1+path, strings.NewReader(`{"challenge":""}`), token)
			if err != nil {
				t.Fatal(err)
			}
			defer resp.Body.Close()

			if resp.StatusCode != http.StatusBadRequest {
				t.Errorf("POST %s = %d", path, resp.StatusCode)
			}
		})
	}
}
