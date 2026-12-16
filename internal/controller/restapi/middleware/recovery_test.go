package middleware_test

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRecoveryMiddleware(t *testing.T) {
	t.Parallel()

	spy := &spyLogger{}
	app := gin.New()
	app.Use(middleware.Recovery(spy))
	app.GET("/panic", func(_ *gin.Context) {
		panic("boom")
	})

	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/panic?debug=1", http.NoBody)
	rec := httptest.NewRecorder()
	app.ServeHTTP(rec, req)

	assert.Equal(t, http.StatusInternalServerError, rec.Code)
	require.Len(t, spy.errors, 1)
	assert.Contains(t, spy.errors[0], "GET /panic?debug=1 PANIC DETECTED: boom")
}
