package v1

import (
	"strings"

	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/request"
	_ "github.com/evrone/go-clean-template/internal/controller/restapi/v1/response" // Swagger error type.
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/gin-gonic/gin"
)

func (r *V1) CountRoutes(routes gin.RoutesInfo) {
	for _, route := range routes {
		if strings.HasPrefix(route.Path, "/v1/") {
			r.tracked++
		}
	}
}

// @Summary 查看仪表盘 (overview)
// @Tags monitor
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Success 200 {object} entity.Overview
// @Failure 400,401,403,404,409 {object} response.Error
// @Router /monitor/overview [get]
func (r *V1) overview(ctx *gin.Context, _ *managementRequest) {
	result, err := r.monitor.Overview(ctx.Request.Context(), r.tracked)
	r.result(ctx, result, err)
}

// @Summary 查看访客趋势 (visitorHistory)
// @Tags monitor
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param hours query int false "Window in hours, zero for all" default(24)
// @Success 200 {object} entity.History
// @Failure 400,401,403,404,409 {object} response.Error
// @Router /monitor/history [get]
func (r *V1) visitorHistory(ctx *gin.Context, _ *managementRequest) {
	var req request.History
	if ctx.ShouldBindQuery(&req) != nil || r.v.Struct(req) != nil {
		r.failure(ctx, entity.ErrInvalidInput)

		return
	}

	result, err := r.monitor.History(ctx.Request.Context(), req.Hours)
	r.result(ctx, result, err)
}

// @Summary 查看仪表盘 (apiFrequency)
// @Tags monitor
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Success 200 {array} entity.Frequency
// @Failure 400,401,403,404,409 {object} response.Error
// @Router /monitor/api-frequency [get]
func (r *V1) apiFrequency(ctx *gin.Context, _ *managementRequest) {
	result, err := r.monitor.Frequency(ctx.Request.Context())
	r.result(ctx, result, err)
}

// @Summary 查看仪表盘 (hotspots)
// @Tags monitor
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param bucketStart query string true "UTC bucket start (RFC 3339)"
// @Success 200 {array} entity.Hotspot
// @Failure 400,401,403,404,409 {object} response.Error
// @Router /monitor/api-frequency/hotspots [get]
func (r *V1) hotspots(ctx *gin.Context, _ *managementRequest) {
	var req request.Hotspots
	if ctx.ShouldBindQuery(&req) != nil || r.v.Struct(req) != nil {
		r.failure(ctx, entity.ErrInvalidInput)

		return
	}

	result, err := r.monitor.Hotspots(ctx.Request.Context(), req.Start)
	r.result(ctx, result, err)
}

// @Summary 查看仪表盘 (runtime)
// @Tags monitor
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Success 200 {object} entity.Runtime
// @Failure 400,401,403,404,409 {object} response.Error
// @Router /monitor/runtime [get]
func (r *V1) runtime(ctx *gin.Context, _ *managementRequest) {
	result, err := r.monitor.Runtime(ctx.Request.Context())
	r.result(ctx, result, err)
}
