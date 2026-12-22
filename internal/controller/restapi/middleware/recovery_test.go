package middleware_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/evrone/go-clean-template/internal/controller/restapi/problem"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRecoveryMiddleware(t *testing.T) {
	t.Parallel()

	spy := &spyLogger{}
	app := gin.New()
	app.Use(middleware.Logger(spy))
	app.Use(middleware.Recovery(spy))
	app.GET("/panic", func(_ *gin.Context) {
		panic("boom")
	})

	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/panic?debug=1", http.NoBody)
	rec := httptest.NewRecorder()
	app.ServeHTTP(rec, req)

	assert.Equal(t, http.StatusInternalServerError, rec.Code)
	require.Equal(t, "application/problem+json", rec.Header().Get("Content-Type"))

	var p problem.Detail
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &p))
	require.Equal(t, rec.Code, p.Status)
	require.Equal(t, "internal server error", p.Detail)
	require.NotContains(t, rec.Body.String(), "boom")
	require.NotContains(t, rec.Body.String(), "debug=1")
	require.NotEmpty(t, p.Instance)
	require.Len(t, spy.infos, 1)
	require.Contains(t, spy.infos[0], p.Instance)
	require.Len(t, spy.errors, 1)
	assert.Contains(t, spy.errors[0], "GET /panic PANIC DETECTED: boom")
	assert.NotContains(t, spy.errors[0], "debug=1")
}

func TestRecoveryAfterWrite(t *testing.T) {
	t.Parallel()

	app := gin.New()
	app.Use(middleware.Recovery(&spyLogger{}))
	app.GET("/stream", func(ctx *gin.Context) {
		ctx.String(http.StatusOK, "started")
		panic("late failure")
	})

	rec := httptest.NewRecorder()
	app.ServeHTTP(rec, httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/stream", http.NoBody))
	require.Equal(t, http.StatusOK, rec.Code)
	require.Equal(t, "started", rec.Body.String())
}
