package httpserver_test

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/evrone/go-clean-template/pkg/httpserver"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestServer_StartAndShutdown(t *testing.T) {
	t.Setenv(gin.EnvGinMode, gin.TestMode)

	l := logger.New("error")
	s := httpserver.New(
		l,
		httpserver.Port("0"),
		httpserver.ShutdownTimeout(time.Second),
	)

	assert.Equal(t, gin.TestMode, gin.Mode())

	s.App.GET("/ping", func(c *gin.Context) {
		c.String(http.StatusOK, "pong")
	})

	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/ping", http.NoBody)
	rec := httptest.NewRecorder()
	s.App.ServeHTTP(rec, req)
	assert.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "pong", rec.Body.String())

	s.Start()

	require.NoError(t, s.Shutdown())
}

func TestServer_Mode(t *testing.T) {
	l := logger.New("error")

	t.Run("defaults to debug when GIN_MODE is unset", func(t *testing.T) {
		t.Setenv(gin.EnvGinMode, "")

		_ = httpserver.New(l)

		assert.Equal(t, gin.DebugMode, gin.Mode())
	})

	t.Run("uses GIN_MODE env var when set", func(t *testing.T) {
		t.Setenv(gin.EnvGinMode, "RELEASE")

		_ = httpserver.New(l)

		assert.Equal(t, gin.ReleaseMode, gin.Mode())
	})

	t.Run("Mode option overrides GIN_MODE env var", func(t *testing.T) {
		t.Setenv(gin.EnvGinMode, gin.DebugMode)

		_ = httpserver.New(l, httpserver.Mode(gin.TestMode))

		assert.Equal(t, gin.TestMode, gin.Mode())
	})
}
