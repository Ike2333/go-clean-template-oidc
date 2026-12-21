package restapi

import (
	"net/http"

	"github.com/evrone/go-clean-template/config"
	_ "github.com/evrone/go-clean-template/docs" // Swagger docs.
	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/evrone/go-clean-template/internal/controller/restapi/problem"
	v1 "github.com/evrone/go-clean-template/internal/controller/restapi/v1"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/gin-gonic/gin"
	"go.opentelemetry.io/contrib/instrumentation/github.com/gin-gonic/gin/otelgin"
)

// NewRouter -.
// Swagger spec:
//
//	@title       Go Clean Template API
//	@description Multi-domain clean architecture template with translation, user, and task management
//	@version     1.0
//	@produce json,application/problem+json
//	@BasePath    /v1
//	@securityDefinitions.apikey BearerAuth
//	@in header
//	@name Authorization
func NewRouter(app *gin.Engine, cfg *config.Config, t usecase.Translation, u usecase.User, tk usecase.Task, rb usecase.RBAC, mon usecase.Monitor, oidc usecase.OIDC, federation usecase.Federation, l logger.Interface) {
	// Options
	app.Use(middleware.Logger(l))
	app.Use(middleware.Recovery(l))
	app.Use(middleware.ConsoleOrigin(cfg.OIDC.Issuer))

	app.HandleMethodNotAllowed = true
	app.NoRoute(func(ctx *gin.Context) {
		problem.Abort(ctx, http.StatusNotFound, "route not found")
	})
	app.NoMethod(func(ctx *gin.Context) {
		problem.Abort(ctx, http.StatusMethodNotAllowed, "method not allowed for this route")
	})

	// Prometheus metrics
	if cfg.Metrics.Enabled {
		prom := middleware.NewPrometheus(cfg.App.Name)
		app.Use(prom.Middleware())
		app.GET("/metrics", prom.Handler())
	}

	// Swagger
	if cfg.Swagger.Enabled {
		app.GET("/swagger/*any", newSwaggerHandler())
	}

	// K8s probe
	app.GET("/healthz", func(ctx *gin.Context) { ctx.Status(http.StatusOK) })

	// Routers
	apiV1Group := app.Group("/v1")
	{
		if cfg.Tracing.Enabled {
			apiV1Group.Use(otelgin.Middleware(cfg.App.Name))
		}

		if mon != nil {
			apiV1Group.Use(middleware.Monitor(mon, l))
		}

		routes := v1.NewRoutes(apiV1Group, t, u, tk, rb, mon, oidc, federation, int(cfg.OIDC.Remember.Seconds()), cfg.Media.PublicBase(), l)
		routes.CountRoutes(app.Routes())
	}
}
