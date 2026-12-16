package middleware_test

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
)

func TestPrometheusMiddleware(t *testing.T) {
	t.Parallel()

	prom := middleware.NewPrometheus("test-service")
	app := gin.New()
	app.Use(prom.Middleware())
	app.GET("/metrics", prom.Handler())
	app.GET("/v1/tasks/:id", func(c *gin.Context) {
		c.String(http.StatusOK, c.Param("id"))
	})

	// Hit a matched route.
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/v1/tasks/42", http.NoBody)
	rec := httptest.NewRecorder()
	app.ServeHTTP(rec, req)
	assert.Equal(t, http.StatusOK, rec.Code)

	// Hit an unmatched route (should not be recorded as a high-cardinality series).
	notFoundReq := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/unknown/path", http.NoBody)
	notFoundRec := httptest.NewRecorder()
	app.ServeHTTP(notFoundRec, notFoundReq)
	assert.Equal(t, http.StatusNotFound, notFoundRec.Code)

	// Scrape /metrics.
	metricsReq := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/metrics", http.NoBody)
	metricsRec := httptest.NewRecorder()
	app.ServeHTTP(metricsRec, metricsReq)

	assert.Equal(t, http.StatusOK, metricsRec.Code)
	body := metricsRec.Body.String()
	assert.Contains(t, body, `http_requests_total{method="GET",path="/v1/tasks/:id",service="test-service",status_code="200"} 1`)
	assert.Contains(t, body, `http_request_duration_seconds_count{method="GET",path="/v1/tasks/:id",service="test-service",status_code="200"} 1`)
	assert.NotContains(t, body, `/unknown/path`)
	assert.NotContains(t, body, `path="/metrics"`)
}
