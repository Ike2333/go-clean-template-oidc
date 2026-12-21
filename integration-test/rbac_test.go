package integration_test

import (
	"net/http"
	"testing"
)

func TestUnassignedAccount(t *testing.T) {
	token := registerAndLogin(t)
	for _, tc := range []struct {
		path   string
		status int
	}{
		{path: "/me", status: http.StatusOK},
		{path: "/role", status: http.StatusForbidden},
		{path: "/organization/tree", status: http.StatusForbidden},
		{path: "/user", status: http.StatusForbidden},
		{path: "/permission", status: http.StatusForbidden},
		{path: "/login-log", status: http.StatusForbidden},
		{path: "/monitor/overview", status: http.StatusForbidden},
		{path: "/oidc-client", status: http.StatusForbidden},
		{path: "/oidc-provider", status: http.StatusForbidden},
	} {
		t.Run(tc.path, func(t *testing.T) {
			resp, err := doAuthenticatedRequest(t.Context(), http.MethodGet, basePathV1+tc.path, http.NoBody, token)
			if err != nil {
				t.Fatal(err)
			}
			defer resp.Body.Close()

			if resp.StatusCode != tc.status {
				t.Errorf("GET %s = %d, want %d", tc.path, resp.StatusCode, tc.status)
			}
		})
	}
}
