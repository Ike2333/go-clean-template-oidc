package middleware_test

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type spyLogger struct {
	mu     sync.Mutex
	infos  []string
	errors []string
}

var _ logger.Interface = (*spyLogger)(nil)

func (s *spyLogger) Debug(_ any, _ ...any) {}

func (s *spyLogger) Info(message string, args ...any) {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.infos = append(s.infos, fmt.Sprintf(message, args...))
}

func (s *spyLogger) Warn(_ string, _ ...any) {}

func (s *spyLogger) Error(message any, args ...any) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if len(args) == 0 {
		s.errors = append(s.errors, fmt.Sprint(message))

		return
	}

	s.errors = append(s.errors, fmt.Sprintf(fmt.Sprint(message), args...))
}

func (s *spyLogger) Fatal(_ any, _ ...any) {}

func TestLoggerMiddleware(t *testing.T) {
	t.Parallel()

	t.Run("omits query values and logs method path status and size", func(t *testing.T) {
		t.Parallel()

		spy := &spyLogger{}
		app := gin.New()
		app.Use(middleware.Logger(spy))
		app.GET("/items", func(c *gin.Context) {
			c.String(http.StatusOK, "hello")
		})

		req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/items?limit=10", http.NoBody)
		rec := httptest.NewRecorder()
		app.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusOK, rec.Code)
		require.Len(t, spy.infos, 1)
		assert.Contains(t, spy.infos[0], "GET /items - 200 5")
		assert.NotContains(t, spy.infos[0], "limit=10")
	})

	t.Run("logs zero body size for empty response", func(t *testing.T) {
		t.Parallel()

		spy := &spyLogger{}
		app := gin.New()
		app.Use(middleware.Logger(spy))
		app.DELETE("/items/1", func(c *gin.Context) {
			c.Status(http.StatusNoContent)
		})

		req := httptest.NewRequestWithContext(t.Context(), http.MethodDelete, "/items/1", http.NoBody)
		rec := httptest.NewRecorder()
		app.ServeHTTP(rec, req)

		assert.Equal(t, http.StatusNoContent, rec.Code)
		require.Len(t, spy.infos, 1)
		assert.Contains(t, spy.infos[0], "DELETE /items/1 - 204 0")
	})
}
