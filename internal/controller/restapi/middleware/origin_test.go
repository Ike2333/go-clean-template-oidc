package middleware_test

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func TestConsoleOrigin(t *testing.T) {
	t.Parallel()

	const web = "https://web.127.0.0.1.nip.io:5173"

	app := gin.New()
	app.Use(middleware.ConsoleOrigin(web))
	app.POST("/v1/auth/refresh", func(c *gin.Context) { c.Status(http.StatusOK) })

	for _, tc := range []struct {
		name, method, origin, site string
		status                     int
	}{
		{"preflight", "OPTIONS", web, "same-site", http.StatusNoContent},
		{"refresh", "POST", web, "same-site", http.StatusOK},
		{"sibling", "POST", "https://s3.127.0.0.1.nip.io:5173", "same-site", http.StatusForbidden},
		{"missing origin", "POST", "", "same-site", http.StatusForbidden},
		{"foreign preflight", "OPTIONS", "https://other.test", "cross-site", http.StatusForbidden},
		{"foreign", "POST", "https://other.test", "", http.StatusForbidden},
		{"same origin", "POST", "https://localhost:5173", "same-origin", http.StatusOK},
		{"native client", "POST", "", "", http.StatusOK},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			rec := httptest.NewRecorder()
			req := httptest.NewRequestWithContext(t.Context(), tc.method, "/v1/auth/refresh", http.NoBody)
			req.Header.Set("Origin", tc.origin)
			req.Header.Set("Sec-Fetch-Site", tc.site)
			app.ServeHTTP(rec, req)
			require.Equal(t, tc.status, rec.Code)

			if tc.origin == web {
				require.Equal(t, web, rec.Header().Get("Access-Control-Allow-Origin"))
				require.Equal(t, "true", rec.Header().Get("Access-Control-Allow-Credentials"))
			} else {
				require.Empty(t, rec.Header().Get("Access-Control-Allow-Origin"))
			}

			if tc.status == http.StatusNoContent {
				require.Contains(t, rec.Header().Get("Access-Control-Allow-Headers"), "X-Organization-Id")
			}
		})
	}
}
