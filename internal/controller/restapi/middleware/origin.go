package middleware

import (
	"net/http"
	"strings"

	"github.com/evrone/go-clean-template/internal/controller/restapi/problem"
	"github.com/gin-gonic/gin"
)

// ConsoleOrigin runs before route matching for OPTIONS. Only the configured
// console can make credentialed cross-origin calls, even on sibling hosts.
func ConsoleOrigin(console string) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		if !strings.HasPrefix(ctx.Request.URL.Path, "/v1/") {
			return
		}

		ctx.Writer.Header().Add("Vary", "Origin")

		origin := ctx.GetHeader("Origin")
		if origin != "" && origin == console {
			ctx.Header("Access-Control-Allow-Origin", console)
			ctx.Header("Access-Control-Allow-Credentials", "true")

			if ctx.Request.Method == http.MethodOptions {
				ctx.Header("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, PATCH, DELETE")
				ctx.Header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Organization-Id")
				ctx.AbortWithStatus(http.StatusNoContent)
			}

			return
		}

		if !localRequest(ctx, origin) {
			problem.Abort(ctx, http.StatusForbidden, "cross-origin request")
		}
	}
}

func localRequest(ctx *gin.Context, origin string) bool {
	switch ctx.Request.Method {
	case http.MethodGet, http.MethodHead:
		return true
	default:
		site := ctx.GetHeader("Sec-Fetch-Site")

		return site == "same-origin" || (origin == "" && (site == "" || site == "none"))
	}
}
