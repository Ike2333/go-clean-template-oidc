package middleware

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/gin-gonic/gin"
)

const _recordTimeout = 150 * time.Millisecond

// Monitor uses the registered template to bound key cardinality.
func Monitor(mon usecase.Monitor, l logger.Interface) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		start := time.Now()

		ctx.Next()

		path := ctx.FullPath()
		if path == "" {
			return
		}

		status := ctx.Writer.Status()
		event := entity.Sample{
			Endpoint: ctx.Request.Method + " " + strings.ReplaceAll(strings.ReplaceAll(path, ":id", "{id}"), ":providerId", "{providerId}"),
			Elapsed:  time.Since(start),
			At:       time.Now().UTC(),
			Visit:    status == http.StatusOK && sessionRoute(path),
			Failed:   status >= http.StatusBadRequest,
		}

		recordCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx.Request.Context()), _recordTimeout)
		defer cancel()

		if err := mon.Record(recordCtx, event); err != nil {
			l.Debug("record monitor sample: %v", err)
		}
	}
}

func sessionRoute(path string) bool {
	switch path {
	case "/v1/auth/login", "/v1/auth/refresh", "/v1/auth/providers/:providerId/callback", "/v1/auth/providers/:providerId/complete":
		return true
	default:
		return false
	}
}
