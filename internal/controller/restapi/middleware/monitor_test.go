package middleware_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

type sampleRecorder struct {
	usecase.Monitor
	samples []entity.Sample
}

func (r *sampleRecorder) Record(_ context.Context, sample entity.Sample) error {
	r.samples = append(r.samples, sample)

	return nil
}

func TestMonitorSamples(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name, route, url, endpoint string
		status                     int
		failed, visit              bool
	}{
		{"client error", "/v1/tasks/:id", "/v1/tasks/123?q=test", "POST /v1/tasks/{id}", http.StatusForbidden, true, false},
		{"server error", "/v1/auth/login", "/v1/auth/login", "POST /v1/auth/login", http.StatusInternalServerError, true, false},
		{"redirect", "/v1/oidc/login", "/v1/oidc/login", "POST /v1/oidc/login", http.StatusSeeOther, false, false},
		{"success", "/v1/auth/login", "/v1/auth/login", "POST /v1/auth/login", http.StatusOK, false, true},
		{"refresh", "/v1/auth/refresh", "/v1/auth/refresh", "POST /v1/auth/refresh", http.StatusOK, false, true},
		{"enrolling", "/v1/auth/providers/:providerId/callback", "/v1/auth/providers/test/callback", "POST /v1/auth/providers/{providerId}/callback", http.StatusAccepted, false, false},
		{"first login", "/v1/auth/providers/:providerId/complete", "/v1/auth/providers/test/complete", "POST /v1/auth/providers/{providerId}/complete", http.StatusOK, false, true},
		{"returning", "/v1/auth/providers/:providerId/callback", "/v1/auth/providers/test/callback", "POST /v1/auth/providers/{providerId}/callback", http.StatusOK, false, true},
		{"unmatched", "/v1/auth/login", "/unknown", "", http.StatusNotFound, false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			mon := &sampleRecorder{}
			app := gin.New()
			app.Use(middleware.Monitor(mon, logger.New("error")))
			app.POST(tc.route, func(c *gin.Context) { c.Status(tc.status) })
			app.ServeHTTP(httptest.NewRecorder(), httptest.NewRequestWithContext(t.Context(), http.MethodPost, tc.url, http.NoBody))

			if tc.endpoint == "" {
				require.Empty(t, mon.samples)

				return
			}

			require.Len(t, mon.samples, 1)
			require.Equal(t, tc.endpoint, mon.samples[0].Endpoint)
			require.Equal(t, tc.failed, mon.samples[0].Failed)
			require.Equal(t, tc.visit, mon.samples[0].Visit)
		})
	}
}
