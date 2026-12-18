package v1

import (
	"errors"
	"net/http"
	"strings"

	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/request"
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/response"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/gin-gonic/gin"
)

// @Summary     Register
// @Description Register a new user
// @ID          register
// @Tags        auth
// @Accept      json
// @Produce     json
// @Param       request body     request.Register true "Registration data"
// @Success     201     {object} entity.User
// @Failure     400     {object} response.Error
// @Failure     409     {object} response.Error
// @Failure     500     {object} response.Error
// @Router      /auth/register [post]
func (r *V1) register(ctx *gin.Context) {
	var body request.Register

	if err := ctx.ShouldBindJSON(&body); err != nil {
		r.l.Error(err, "restapi - v1 - register")
		errorResponse(ctx, http.StatusBadRequest, "invalid request body")

		return
	}

	if err := r.v.Struct(body); err != nil {
		r.l.Error(err, "restapi - v1 - register")
		errorResponse(ctx, http.StatusBadRequest, "invalid request body")

		return
	}

	user, err := r.u.Register(ctx.Request.Context(), body.Username, body.Email, body.Password)
	if err != nil {
		r.l.Error(err, "restapi - v1 - register")

		if errors.Is(err, entity.ErrUserAlreadyExists) {
			errorResponse(ctx, http.StatusConflict, "user already exists")

			return
		}

		errorResponse(ctx, http.StatusInternalServerError, "internal server error")

		return
	}

	ctx.JSON(http.StatusCreated, user)
}

// @Summary     Login
// @Description Authenticate user and get JWT token
// @ID          login
// @Tags        auth
// @Accept      json
// @Produce     json
// @Param       request body     request.Login true "Login credentials"
// @Success     200     {object} response.Token
// @Failure     400     {object} response.Error
// @Failure     401     {object} response.Error
// @Failure     500     {object} response.Error
// @Router      /auth/login [post]
func (r *V1) login(ctx *gin.Context) {
	var body request.Login

	if err := ctx.ShouldBindJSON(&body); err != nil {
		r.l.Error(err, "restapi - v1 - login")
		errorResponse(ctx, http.StatusBadRequest, "invalid request body")

		return
	}

	if err := r.v.Struct(body); err != nil {
		r.l.Error(err, "restapi - v1 - login")
		errorResponse(ctx, http.StatusBadRequest, "invalid request body")

		return
	}

	token, err := r.u.Login(ctx.Request.Context(), body.Email, body.Password)
	if err != nil {
		r.l.Error(err, "restapi - v1 - login")

		if errors.Is(err, entity.ErrInvalidCredentials) {
			errorResponse(ctx, http.StatusUnauthorized, "invalid credentials")

			return
		}

		errorResponse(ctx, http.StatusInternalServerError, "internal server error")

		return
	}

	sendTokens(ctx, token)
}

// @Summary     Get profile
// @Description Get current user profile
// @ID          profile
// @Tags        user
// @Produce     json
// @Success     200 {object} entity.User
// @Failure     401 {object} response.Error
// @Failure     404 {object} response.Error
// @Failure     500 {object} response.Error
// @Security    BearerAuth
// @Router      /user/profile [get]
func (r *V1) profile(ctx *gin.Context) {
	userID, ok := middleware.UserIDFromContext(ctx)
	if !ok {
		errorResponse(ctx, http.StatusUnauthorized, "unauthorized")

		return
	}

	user, err := r.u.GetUser(ctx.Request.Context(), userID)
	if err != nil {
		r.l.Error(err, "restapi - v1 - profile")

		if errors.Is(err, entity.ErrUserNotFound) {
			errorResponse(ctx, http.StatusNotFound, "user not found")

			return
		}

		errorResponse(ctx, http.StatusInternalServerError, "internal server error")

		return
	}

	ctx.JSON(http.StatusOK, user)
}

const _refreshCookie = "refresh_token"

func setRefresh(ctx *gin.Context, value string, age int) {
	ctx.Header("Cache-Control", "no-store")
	ctx.SetSameSite(http.SameSiteStrictMode)
	ctx.SetCookie(_refreshCookie, value, age, "/v1/auth", "", true, true)
}

func sendTokens(ctx *gin.Context, t entity.Tokens) {
	setRefresh(ctx, t.Refresh, t.MaxAge)
	ctx.JSON(http.StatusOK, response.Token{Token: t.Access, Access: t.Access, Type: "Bearer", ExpiresIn: t.ExpiresIn})
}

func sameOrigin(ctx *gin.Context) bool {
	switch ctx.GetHeader("Sec-Fetch-Site") {
	case "", "same-origin", "none":
		return true
	default:
		errorResponse(ctx, http.StatusForbidden, "cross-origin request")

		return false
	}
}

// @Summary Rotate refresh cookie
// @Tags auth
// @Success 200 {object} response.Token
// @Failure 400,401,403 {object} response.Error
// @Router /auth/refresh [post]
func (r *V1) refresh(ctx *gin.Context) {
	if !sameOrigin(ctx) {
		return
	}

	raw, err := ctx.Cookie(_refreshCookie)
	if err != nil || raw == "" {
		errorResponse(ctx, http.StatusBadRequest, "missing refresh token")

		return
	}

	pair, err := r.u.Refresh(ctx.Request.Context(), raw)
	if err != nil {
		r.l.Error(err, "restapi - refresh")

		if errors.Is(err, entity.ErrInvalidCredentials) {
			setRefresh(ctx, "", -1)
			errorResponse(ctx, http.StatusUnauthorized, "invalid refresh token")

			return
		}

		errorResponse(ctx, http.StatusInternalServerError, "internal server error")

		return
	}

	sendTokens(ctx, pair)
}

// @Summary Revoke session
// @Tags auth
// @Success 204
// @Failure 403 {object} response.Error
// @Router /auth/logout [post]
func (r *V1) logout(ctx *gin.Context) {
	if !sameOrigin(ctx) {
		return
	}

	raw, err := ctx.Cookie(_refreshCookie)
	if err != nil {
		raw = ""
	}

	access := strings.TrimPrefix(ctx.GetHeader("Authorization"), "Bearer ")
	if err := r.u.Logout(ctx.Request.Context(), raw, access); err != nil {
		r.l.Error(err, "restapi - logout")
		errorResponse(ctx, http.StatusInternalServerError, "internal server error")

		return
	}

	setRefresh(ctx, "", -1)
	ctx.Status(http.StatusNoContent)
}
