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

		visit := ctx.Writer.Status() == http.StatusOK && (path == "/v1/auth/login" || path == "/v1/auth/refresh")
		event := entity.Sample{Endpoint: ctx.Request.Method + " " + strings.ReplaceAll(path, ":id", "{id}"), Elapsed: time.Since(start), At: time.Now().UTC(), Visit: visit}

		recordCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx.Request.Context()), _recordTimeout)
		defer cancel()

		if err := mon.Record(recordCtx, event); err != nil {
			l.Debug("record monitor sample: %v", err)
		}
	}
}
