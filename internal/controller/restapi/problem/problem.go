// Package problem writes RFC 9457 error responses for the REST transport.
package problem

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

const _instanceKey = "problem.instance"

// Detail describes one HTTP failure. Detail text must be safe for the caller.
type Detail struct {
	Type     string `json:"type" example:"/v1/auth/login#401"`
	Title    string `json:"title" example:"Unauthorized"`
	Status   int    `json:"status" example:"401"`
	Detail   string `json:"detail" example:"invalid credentials"`
	Instance string `json:"instance" example:"urn:uuid:73d54397-1ab0-4c2b-bbcc-aa35477ec8df"`
} // @name ProblemDetail

// Abort stops the handler chain. A response already being streamed cannot be replaced.
func Abort(ctx *gin.Context, status int, detail string) {
	ctx.Abort()

	if ctx.Writer.Written() {
		return
	}

	// Only use registered route templates, never query strings or caller-supplied IDs.
	kind := "about:blank"
	if path := ctx.FullPath(); path != "" {
		kind = path + "#" + strconv.Itoa(status)
	}

	instance := uuid.New().URN()
	ctx.Set(_instanceKey, instance)
	ctx.Header("Content-Type", "application/problem+json")
	ctx.JSON(status, Detail{Type: kind, Title: http.StatusText(status), Status: status, Detail: detail, Instance: instance})
}

// Instance correlates a problem response with its request log.
func Instance(ctx *gin.Context) string {
	return ctx.GetString(_instanceKey)
}
