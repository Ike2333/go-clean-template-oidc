package restapi_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/evrone/go-clean-template/internal/controller/restapi/problem"
	"github.com/google/uuid"
	"github.com/stretchr/testify/require"
)

func TestProblemResponses(t *testing.T) {
	t.Parallel()
	app := newTestRouter(t)

	const login = "/v1/auth/login"
	for _, tc := range []struct {
		name, method, path, body, origin string
		status                           int
		kind, detail                     string
	}{
		{"malformed JSON", http.MethodPost, login, `{"password":"private-value",`, "", http.StatusBadRequest, login + "#400", "invalid JSON request body"},
		{"validation", http.MethodPost, login, `{"username":"private-value"}`, "", http.StatusBadRequest, login + "#400", "password is required"},
		{"query", http.MethodGet, "/v1/auth/username-available", "", "", http.StatusBadRequest, "/v1/auth/username-available#400", "username is required"},
		{"authentication", http.MethodGet, "/v1/tasks/private-value", "", "", http.StatusUnauthorized, "/v1/tasks/:taskId#401", "missing authorization header"},
		{"origin", http.MethodPost, login, "", "https://foreign.example", http.StatusForbidden, login + "#403", "cross-origin request"},
		{"unknown route", http.MethodGet, "/v1/missing/private-value", "", "", http.StatusNotFound, "about:blank", "route not found"},
		{"wrong method", http.MethodGet, login, "", "", http.StatusMethodNotAllowed, "about:blank", "method not allowed for this route"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			req := httptest.NewRequestWithContext(t.Context(), tc.method, tc.path+"?challenge=private-value", strings.NewReader(tc.body))
			req.Header.Set("Origin", tc.origin)
			req.Header.Set("Content-Type", "application/json")

			rec := httptest.NewRecorder()
			app.ServeHTTP(rec, req)
			require.Equal(t, tc.status, rec.Code)
			require.Equal(t, "application/problem+json", rec.Header().Get("Content-Type"))
			require.NotContains(t, rec.Body.String(), "private-value")

			var p problem.Detail
			require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &p))
			require.Equal(t, tc.kind, p.Type)
			require.Equal(t, tc.detail, p.Detail)
			require.Equal(t, rec.Code, p.Status)
			require.Equal(t, http.StatusText(rec.Code), p.Title)
			id, err := uuid.Parse(p.Instance)
			require.NoError(t, err)
			require.Equal(t, id.URN(), p.Instance)

			if tc.status == http.StatusMethodNotAllowed {
				require.Contains(t, rec.Header().Get("Allow"), http.MethodPost)
			}
		})
	}
}
