package v1

import (
	"net/http"
	"time"

	_ "github.com/evrone/go-clean-template/internal/controller/restapi/problem" // Swagger problem schema.
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/request"
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/response"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/gin-gonic/gin"
)

// @Summary List external identity providers without secrets
// @Tags federation
// @Security BearerAuth
// @Success 200 {array} entity.Provider
// @Failure 401,403,500 {object} problem.Detail
// @Router /oidc-provider [get]
func (r *V1) providers(ctx *gin.Context, _ *managementRequest) {
	rows, err := r.federation.Providers(ctx.Request.Context())
	if err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.Header("Cache-Control", "no-store")
	ctx.JSON(http.StatusOK, rows)
}

// @Summary Add an external identity provider
// @Tags federation
// @Security BearerAuth
// @Accept json
// @Param request body request.Provider true "Provider settings"
// @Success 204
// @Failure 400,401,403,409,500 {object} problem.Detail
// @Router /oidc-provider [post]
func (r *V1) createProvider(ctx *gin.Context, _ *managementRequest) {
	r.saveProvider(ctx, true)
}

// @Summary Update an identity provider, leaving the secret empty to preserve it
// @Tags federation
// @Security BearerAuth
// @Accept json
// @Param providerId path string true "Provider ID"
// @Param request body request.Provider true "Settings and current revision"
// @Success 204
// @Failure 400,401,403,409,500 {object} problem.Detail
// @Router /oidc-provider/{providerId} [put]
func (r *V1) updateProvider(ctx *gin.Context, _ *managementRequest) {
	r.saveProvider(ctx, false)
}

func (r *V1) saveProvider(ctx *gin.Context, create bool) {
	var body request.Provider
	if !r.bind(ctx, &body) {
		return
	}

	if !create && body.ID != ctx.Param("providerId") {
		r.failure(ctx, entity.ErrInvalidInput)

		return
	}

	p := &entity.Provider{
		ID:               body.ID,
		Name:             body.Name,
		Enabled:          body.Enabled,
		ConfigurationURL: body.ConfigurationURL,
		ClientID:         body.ClientID,
		Secret:           body.Secret,
		Scopes:           body.Scopes,
		Audiences:        body.Audiences,
		Dynamic:          body.Dynamic,
		RedirectURI:      body.RedirectURI,
		Revision:         body.Revision,
	}
	if err := r.federation.Save(ctx.Request.Context(), p, create); err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.Status(http.StatusNoContent)
}

// @Summary Remove an identity provider without deleting local users
// @Tags federation
// @Security BearerAuth
// @Param providerId path string true "Provider ID"
// @Success 204
// @Failure 400,401,403,404,500 {object} problem.Detail
// @Router /oidc-provider/{providerId} [delete]
func (r *V1) deleteProvider(ctx *gin.Context, _ *managementRequest) {
	if err := r.federation.Delete(ctx.Request.Context(), ctx.Param("providerId")); err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.Status(http.StatusNoContent)
}

// @Summary List enabled sign-in options
// @Tags federation
// @Success 200 {array} entity.ProviderLink
// @Failure 500 {object} problem.Detail
// @Router /auth/providers [get]
func (r *V1) providerLinks(ctx *gin.Context) {
	ctx.Header("Cache-Control", "no-store")

	rows, err := r.federation.Links(ctx.Request.Context())
	if err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.JSON(http.StatusOK, rows)
}

const _bindingCookie = "__Host-oidc-login-"

// @Summary Begin browser sign-in with an external identity provider
// @Tags federation
// @Param providerId path string true "Provider ID"
// @Success 200 {object} entity.AuthorizationURL
// @Failure 400,404,500,503 {object} problem.Detail
// @Router /auth/providers/{providerId}/start [post]
func (r *V1) startSignIn(ctx *gin.Context) {
	result, err := r.federation.Start(ctx.Request.Context(), ctx.Param("providerId"))
	if err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.Header("Cache-Control", "no-store")
	ctx.SetSameSite(http.SameSiteLaxMode)
	ctx.SetCookie(_bindingCookie+result.State, result.Binding, result.MaxAge, "/", "", true, true)
	ctx.JSON(http.StatusOK, result)
}

// @Summary Exchange the authorization code for a session or a username prompt
// @Tags federation
// @Accept json
// @Param providerId path string true "Provider ID"
// @Param request body request.Callback true "Authorization response"
// @Success 200 {object} response.Token
// @Success 202 {object} response.Enrollment
// @Failure 400,401,403,404,500,503 {object} problem.Detail
// @Router /auth/providers/{providerId}/callback [post]
func (r *V1) signInCallback(ctx *gin.Context) {
	var body request.Callback
	if !r.bind(ctx, &body) {
		return
	}

	r.externalLogin(ctx, &entity.LoginRequest{State: body.State, Code: body.Code})
}

// @Summary Finish first sign-in with a unique local username
// @Tags federation
// @Accept json
// @Param providerId path string true "Provider ID"
// @Param request body request.CompleteSignIn true "Username and sign-in state"
// @Success 200 {object} response.Token
// @Failure 400,401,403,404,409,500 {object} problem.Detail
// @Router /auth/providers/{providerId}/complete [post]
func (r *V1) completeSignIn(ctx *gin.Context) {
	var body request.CompleteSignIn
	if !r.bind(ctx, &body) {
		return
	}

	r.externalLogin(ctx, &entity.LoginRequest{State: body.State, Username: body.Username})
}

func (r *V1) externalLogin(ctx *gin.Context, req *entity.LoginRequest) {
	ctx.Header("Cache-Control", "no-store")

	cookie := _bindingCookie + req.State

	binding, err := ctx.Cookie(cookie)
	if err != nil {
		r.failure(ctx, entity.ErrInvalidCredentials)

		return
	}

	req.ProviderID = ctx.Param("providerId")
	req.Binding = binding
	req.Client = clientInfo(ctx)

	action := r.federation.Callback
	if req.Username != "" {
		action = r.federation.Complete
	}

	result, err := action(ctx.Request.Context(), req)
	if err != nil {
		r.failure(ctx, err)

		return
	}

	if result.Tokens == nil {
		remaining := max(0, int64(time.Until(result.EnrollmentDeadline)/time.Second))
		ctx.JSON(http.StatusAccepted, response.Enrollment{UsernameRequired: true, ExpiresIn: remaining})

		return
	}

	ctx.SetCookie(cookie, "", -1, "/", "", true, true)
	sendTokens(ctx, *result.Tokens)
}
