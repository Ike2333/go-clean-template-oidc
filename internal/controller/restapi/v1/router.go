package v1

import (
	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

// NewRoutes -.
func NewRoutes(apiV1Group *gin.RouterGroup, t usecase.Translation, u usecase.User, tk usecase.Task, rb usecase.RBAC, mon usecase.Monitor, oidc usecase.OIDC, lifetime int, mediaBase string, l logger.Interface) *V1 {
	r := &V1{oidc: oidc, oidcLifetime: lifetime, mediaBase: mediaBase, monitor: mon, rb: rb, t: t, u: u, tk: tk, l: l, v: validator.New(validator.WithRequiredStructEnabled())}

	// Public routes
	apiV1Group.GET("/media/:key", r.image)

	authGroup := apiV1Group.Group("/auth")
	{
		authGroup.POST("/oidc/anonymous", r.oidcAnonymous)
		authGroup.POST("/oidc/logout", r.oidcPublicLogout)
		authGroup.POST("/register", r.register)
		authGroup.POST("/login", r.login)
		authGroup.GET("/username-available", r.usernameAvailable)
		authGroup.POST("/refresh", r.refresh)
		authGroup.POST("/logout", r.logout)
	}

	// Protected routes
	protected := apiV1Group.Group("", middleware.Auth(u.Authenticate))

	protected.POST("/me/oidc/login", r.oidcLogin)
	protected.POST("/me/oidc/consent", r.oidcConsent)
	protected.POST("/me/oidc/logout", r.oidcLogout)
	protected.POST("/me", r.changePassword)
	protected.GET("/me", r.me)
	protected.POST("/me/avatar/presign", r.personalImage(r.reserve))
	protected.POST("/me/avatar/confirm", r.personalImage(r.confirm))
	protected.DELETE("/me/avatar", r.personalImage(r.removeImage))
	protected.PUT("/me", r.updateMe)
	protected.POST("/me/organization", r.switchOrganization)
	r.managementRoutes(protected)

	userGroup := protected.Group("/user")
	{
		userGroup.GET("/profile", r.profile)
	}

	taskGroup := protected.Group("/tasks")
	{
		taskGroup.POST("/", r.createTask)
		taskGroup.GET("/", r.listTasks)
		taskGroup.GET("/:id", r.getTask)
		taskGroup.PUT("/:id", r.updateTask)
		taskGroup.PATCH("/:id/status", r.transitionTask)
		taskGroup.DELETE("/:id", r.deleteTask)
	}

	translationGroup := protected.Group("/translation")
	{
		translationGroup.GET("/history", r.history)
		translationGroup.POST("/do-translate", r.doTranslate)
	}

	return r
}
