package v1

import (
	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/gin-gonic/gin"
)

// NewRoutes -.
func NewRoutes(apiV1Group *gin.RouterGroup, t usecase.Translation, u usecase.User, tk usecase.Task, rb usecase.RBAC, mon usecase.Monitor, oidc usecase.OIDC, federation usecase.Federation, lifetime int, mediaBase string, l logger.Interface) *V1 {
	r := &V1{federation: federation, oidc: oidc, oidcLifetime: lifetime, mediaBase: mediaBase, monitor: mon, rb: rb, t: t, u: u, tk: tk, l: l, v: newValidator()}

	// Public routes
	apiV1Group.GET("/media/:key", r.image)

	authGroup := apiV1Group.Group("/auth")
	{
		authGroup.GET("/providers", r.providerLinks)
		authGroup.POST("/providers/:providerId/start", r.startSignIn)
		authGroup.POST("/providers/:providerId/callback", r.signInCallback)
		authGroup.POST("/providers/:providerId/complete", r.completeSignIn)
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

	return r
}
