package v1

import (
	"net/http"
	"strings"

	_ "github.com/evrone/go-clean-template/internal/controller/restapi/problem" // Swagger problem schema.
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/request"
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/response"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/gin-gonic/gin"
)

const _oidcCookie = "__Secure-oidc-session"

// @Summary List OIDC clients
// @Tags oidc
// @Security BearerAuth
// @Param pageToken query string false "Page token"
// @Success 200 {object} entity.OIDCPage
// @Failure 400,401,403,503 {object} problem.Detail
// @Router /oidc-client [get]
func (r *V1) oidcClients(ctx *gin.Context, _ *managementRequest) {
	page, err := r.oidc.Clients(ctx.Request.Context(), ctx.Query("pageToken"))
	if err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.JSON(http.StatusOK, page)
}

// @Summary Get an OIDC client
// @Tags oidc
// @Security BearerAuth
// @Param clientId path string true "Client ID"
// @Success 200 {object} entity.OIDCClient
// @Failure 400,401,403,404,503 {object} problem.Detail
// @Router /oidc-client/{clientId} [get]
func (r *V1) oidcClient(ctx *gin.Context, _ *managementRequest) {
	client, err := r.oidc.Client(ctx.Request.Context(), ctx.Param("clientId"))
	if err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.JSON(http.StatusOK, client)
}

// @Summary Register an OIDC client
// @Tags oidc
// @Security BearerAuth
// @Accept json
// @Param request body request.OIDCClient true "Registration"
// @Success 201 {object} response.SavedClient
// @Failure 400,401,403,409,503 {object} problem.Detail
// @Router /oidc-client [post]
func (r *V1) createClient(ctx *gin.Context, _ *managementRequest) {
	r.saveClient(ctx, true)
}

// @Summary Update callbacks or rotate an OIDC client secret
// @Tags oidc
// @Security BearerAuth
// @Accept json
// @Param clientId path string true "Client ID"
// @Param request body request.OIDCClient true "Registration"
// @Success 200 {object} response.SavedClient
// @Failure 400,401,403,404,503 {object} problem.Detail
// @Router /oidc-client/{clientId} [put]
func (r *V1) updateClient(ctx *gin.Context, _ *managementRequest) {
	r.saveClient(ctx, false)
}

func (r *V1) saveClient(ctx *gin.Context, create bool) {
	var input request.OIDCClient
	if !r.bind(ctx, &input) {
		return
	}

	if !create && input.ID != ctx.Param("clientId") {
		r.failure(ctx, entity.ErrInvalidInput)

		return
	}

	client, err := r.oidc.SaveClient(ctx.Request.Context(), &entity.OIDCClient{ID: input.ID, Secret: input.Secret, Redirects: input.Redirects, LogoutRedirects: input.LogoutRedirects}, create)
	if err != nil {
		r.failure(ctx, err)

		return
	}

	status := http.StatusOK
	if create {
		status = http.StatusCreated
	}

	ctx.Header("Cache-Control", "no-store")
	ctx.JSON(status, response.SavedClient{OIDCClient: *client, ClientSecret: client.Secret})
}

// @Summary Delete an OIDC client
// @Tags oidc
// @Security BearerAuth
// @Param clientId path string true "Client ID"
// @Success 204
// @Failure 400,401,403,404,503 {object} problem.Detail
// @Router /oidc-client/{clientId} [delete]
func (r *V1) deleteClient(ctx *gin.Context, _ *managementRequest) {
	if err := r.oidc.DeleteClient(ctx.Request.Context(), ctx.Param("clientId")); err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.Status(http.StatusNoContent)
}

// @Summary Inspect an anonymous OIDC challenge
// @Tags oidc
// @Accept json
// @Param request body request.OIDCInteraction true "Challenge and optional decision"
// @Success 200 {object} entity.InteractionResult
// @Failure 400,401,403,404,503 {object} problem.Detail
// @Router /auth/oidc/anonymous [post]
func (r *V1) oidcAnonymous(ctx *gin.Context) {
	r.interaction(ctx, "", false)
}

// @Summary Handle anonymous OIDC logout
// @Tags oidc
// @Accept json
// @Param request body request.OIDCInteraction true "Challenge and optional decision"
// @Success 200 {object} entity.InteractionResult
// @Failure 400,401,403,404,503 {object} problem.Detail
// @Router /auth/oidc/logout [post]
func (r *V1) oidcPublicLogout(ctx *gin.Context) {
	r.interaction(ctx, entity.OIDCLogout, false)
}

// @Summary Authenticate an OIDC request
// @Tags oidc
// @Security BearerAuth
// @Accept json
// @Param request body request.OIDCInteraction true "Challenge and optional decision"
// @Success 200 {object} entity.InteractionResult
// @Failure 400,401,403,404,503 {object} problem.Detail
// @Router /me/oidc/login [post]
func (r *V1) oidcLogin(ctx *gin.Context) {
	r.interaction(ctx, entity.OIDCLogin, true)
}

// @Summary Inspect or decide an OIDC consent request
// @Tags oidc
// @Security BearerAuth
// @Accept json
// @Param request body request.OIDCInteraction true "Challenge and optional decision"
// @Success 200 {object} entity.InteractionResult
// @Failure 400,401,403,404,503 {object} problem.Detail
// @Router /me/oidc/consent [post]
func (r *V1) oidcConsent(ctx *gin.Context) {
	r.interaction(ctx, entity.OIDCConsent, true)
}

// @Summary Handle OIDC logout
// @Tags oidc
// @Security BearerAuth
// @Accept json
// @Param request body request.OIDCInteraction true "Challenge and optional decision"
// @Success 200 {object} entity.InteractionResult
// @Failure 400,401,403,404,503 {object} problem.Detail
// @Router /me/oidc/logout [post]
func (r *V1) oidcLogout(ctx *gin.Context) {
	r.interaction(ctx, entity.OIDCLogout, true)
}

func (r *V1) interaction(ctx *gin.Context, stage string, authenticated bool) {
	ctx.Header("Cache-Control", "no-store")

	in := &entity.Interaction{Stage: stage}

	if authenticated {
		a, ok := r.access(ctx, "", 0)
		if !ok {
			return
		}

		in.Access = a
		in.Token = strings.TrimPrefix(ctx.GetHeader("Authorization"), "Bearer ")
	}

	var body request.OIDCInteraction
	if !r.bind(ctx, &body) {
		return
	}

	if stage == "" {
		in.Stage = strings.ToLower(body.Stage)
	}

	in.Challenge, in.Password, in.Allow, in.Remember = body.Challenge, body.Password, body.Allow, body.Remember

	view, err := r.oidc.Interact(ctx.Request.Context(), in)
	if err != nil {
		r.failure(ctx, err)

		return
	}

	if view.Session != "" {
		oidcCookie(ctx, view.Session, r.oidcLifetime)
	}

	if stage == entity.OIDCLogout && view.RedirectTo != "" {
		oidcCookie(ctx, "", -1)
	}

	ctx.JSON(http.StatusOK, view)
}

func oidcCookie(ctx *gin.Context, value string, age int) {
	ctx.SetSameSite(http.SameSiteStrictMode)
	ctx.SetCookie(_oidcCookie, value, age, "/v1/auth", "", true, true)
}

func (r *V1) endOIDC(ctx *gin.Context) {
	if cookie, err := ctx.Cookie(_oidcCookie); err == nil {
		oidcCookie(ctx, "", -1)

		if err := r.oidc.EndSession(ctx.Request.Context(), cookie); err != nil {
			r.l.Error(err)
		}
	}
}
