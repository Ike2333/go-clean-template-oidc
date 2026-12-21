package middleware

import (
	"context"
	"net/http"
	"strings"

	"github.com/evrone/go-clean-template/internal/controller/restapi/problem"
	"github.com/gin-gonic/gin"
)

const (
	_bearerParts = 2
	_userIDKey   = "userID"
)

// UserIDFromContext extracts the authenticated user ID from the Gin context.
func UserIDFromContext(ctx *gin.Context) (int64, bool) {
	val, exists := ctx.Get(_userIDKey)
	if !exists {
		return 0, false
	}

	userID, ok := val.(int64)

	return userID, ok
}

// Auth returns a JWT authentication middleware for Gin.
func Auth(authenticate func(context.Context, string) (int64, error)) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		header := ctx.GetHeader("Authorization")
		if header == "" {
			problem.Abort(ctx, http.StatusUnauthorized, "missing authorization header")

			return
		}

		parts := strings.SplitN(header, " ", _bearerParts)
		if len(parts) != _bearerParts || parts[0] != "Bearer" {
			problem.Abort(ctx, http.StatusUnauthorized, "invalid authorization header format")

			return
		}

		userID, err := authenticate(ctx.Request.Context(), parts[1])
		if err != nil {
			problem.Abort(ctx, http.StatusUnauthorized, "invalid or expired token")

			return
		}

		ctx.Set(_userIDKey, userID)
		ctx.Next()
	}
}
