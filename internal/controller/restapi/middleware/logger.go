package middleware

import (
	"strconv"
	"strings"

	"github.com/evrone/go-clean-template/internal/controller/restapi/problem"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/gin-gonic/gin"
)

func buildRequestMessage(ctx *gin.Context) string {
	var result strings.Builder

	result.WriteString(ctx.ClientIP())
	result.WriteString(" - ")
	result.WriteString(ctx.Request.Method)
	result.WriteString(" ")
	result.WriteString(ctx.Request.URL.RequestURI())
	result.WriteString(" - ")
	result.WriteString(strconv.Itoa(ctx.Writer.Status()))
	result.WriteString(" ")
	result.WriteString(strconv.Itoa(max(ctx.Writer.Size(), 0)))

	if instance := problem.Instance(ctx); instance != "" {
		result.WriteString(" ")
		result.WriteString(instance)
	}

	return result.String()
}

// Logger returns a request logging middleware for Gin.
func Logger(l logger.Interface) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		ctx.Next()

		l.Info("%s", buildRequestMessage(ctx))
	}
}
