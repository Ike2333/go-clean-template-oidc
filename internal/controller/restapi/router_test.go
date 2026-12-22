package restapi_test

import (
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/evrone/go-clean-template/config"
	"github.com/evrone/go-clean-template/internal/controller/restapi"
	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/evrone/go-clean-template/internal/usecase/user"
	"github.com/evrone/go-clean-template/pkg/jwt"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
)

func TestMain(m *testing.M) {
	gin.SetMode(gin.TestMode)
	os.Exit(m.Run())
}

func newTestRouter(t *testing.T) *gin.Engine {
	t.Helper()

	cfg := &config.Config{}
	cfg.App.Name = "go-clean-template"
	cfg.Metrics.Enabled = true
	cfg.Swagger.Enabled = true
	cfg.Tracing.Enabled = true

	app := gin.New()
	jwtManager := jwt.New("test-secret", time.Hour)
	l := logger.New("error")

	restapi.NewRouter(app, cfg, nil, user.New(nil, jwtManager, nil), nil, nil, nil, nil, nil, l, middleware.NewPrometheus(cfg.App.Name))

	return app
}

func TestNewRouter_SystemEndpoints(t *testing.T) {
	t.Parallel()

	app := newTestRouter(t)

	t.Run("healthz returns 200", func(t *testing.T) {
		t.Parallel()

		req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/healthz", http.NoBody)
		rec := httptest.NewRecorder()
		app.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusOK, rec.Code)
	})

	t.Run("metrics returns prometheus exposition", func(t *testing.T) {
		t.Parallel()

		req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/metrics", http.NoBody)
		rec := httptest.NewRecorder()
		app.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusOK, rec.Code)
		assert.Contains(t, rec.Body.String(), "go_goroutines")
	})
}

func TestNewRouter_SwaggerRedirect(t *testing.T) {
	t.Parallel()

	app := newTestRouter(t)

	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/swagger/", http.NoBody)
	rec := httptest.NewRecorder()
	app.ServeHTTP(rec, req)

	assert.Equal(t, http.StatusMovedPermanently, rec.Code)
	assert.Equal(t, "/swagger/index.html", rec.Header().Get("Location"))
}

func TestNewRouter_SwaggerAssets(t *testing.T) {
	t.Parallel()

	app := newTestRouter(t)

	tests := []struct {
		name        string
		path        string
		status      int
		contentType string
		bodySubstr  string
	}{
		{"index.html", "/swagger/index.html", http.StatusOK, "text/html", "swagger-ui"},
		{"initializer.js", "/swagger/swagger-initializer.js", http.StatusOK, "application/javascript", `url: "./doc.json"`},
		{"doc.json", "/swagger/doc.json", http.StatusOK, "application/json", "Go Clean Template API"},
		{"index.css", "/swagger/index.css", http.StatusOK, "text/css", ""},
		{"missing asset", "/swagger/does-not-exist.js", http.StatusNotFound, "", ""},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, tc.path, http.NoBody)
			rec := httptest.NewRecorder()
			app.ServeHTTP(rec, req)

			assert.Equal(t, tc.status, rec.Code)

			if tc.contentType != "" {
				assert.Contains(t, rec.Header().Get("Content-Type"), tc.contentType)
			}

			if tc.bodySubstr != "" {
				assert.Contains(t, rec.Body.String(), tc.bodySubstr)
			}
		})
	}
}
