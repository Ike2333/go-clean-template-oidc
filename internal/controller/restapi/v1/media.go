package v1

import (
	"encoding/json"
	"net/http"
	"strings"

	_ "github.com/evrone/go-clean-template/internal/controller/restapi/problem" // Swagger problem schema.
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/request"
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/response"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/gin-gonic/gin"
)

func (r *V1) personalImage(handle func(*gin.Context, *managementRequest)) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		a, ok := r.access(ctx, "", 0)
		if ok {
			handle(ctx, &managementRequest{Access: a})
		}
	}
}

// @Summary Reserve an avatar or organization logo upload
// @Tags media
// @Security BearerAuth
// @Param request body request.ReserveImage true "JPEG metadata"
// @Param id path int true "Organization ID"
// @Success 200 {object} response.Upload
// @Failure 400,401,403,409,500 {object} problem.Detail
// @Router /me/avatar/presign [post]
// @Router /organization/{id}/logo [post]
func (r *V1) reserve(ctx *gin.Context, m *managementRequest) {
	var req request.ReserveImage
	if !r.bind(ctx, &req) {
		return
	}

	t, err := r.rb.Reserve(ctx.Request.Context(), m.Access, m.id, req.Size)
	if err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.Header("Cache-Control", "no-store")
	ctx.JSON(http.StatusOK, response.Upload{
		UploadURL: t.URL, Method: http.MethodPut, ContentType: entity.JPEG,
		Headers: t.Headers, ObjectKey: t.Key, ExpiresAt: t.ExpiresAt,
	})
}

// @Summary Publish the uploaded JPEG
// @Tags media
// @Security BearerAuth
// @Param request body request.ConfirmImage true "Object key"
// @Param id path int true "Organization ID"
// @Success 204
// @Failure 400,401,403,409,500 {object} problem.Detail
// @Router /me/avatar/confirm [post]
// @Router /organization/{id}/logo/confirm [post]
func (r *V1) confirm(ctx *gin.Context, m *managementRequest) {
	var req request.ConfirmImage
	if !r.bind(ctx, &req) {
		return
	}

	r.attach(ctx, m, req.ObjectKey)
}

// @Summary Remove the current avatar or organization logo
// @Tags media
// @Security BearerAuth
// @Param id path int true "Organization ID"
// @Success 204
// @Failure 400,401,403,409,500 {object} problem.Detail
// @Router /me/avatar [delete]
// @Router /organization/{id}/logo [delete]
func (r *V1) removeImage(ctx *gin.Context, m *managementRequest) {
	r.attach(ctx, m, "")
}

func (r *V1) attach(ctx *gin.Context, m *managementRequest, key string) {
	if err := r.rb.Attach(ctx.Request.Context(), m.Actor, m.id, key); err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.Status(http.StatusNoContent)
}

// @Summary Read a legacy PostgreSQL image
// @Tags media
// @Param key path string true "Object key"
// @Produce jpeg,application/problem+json
// @Success 200 {file} file
// @Failure 400,404,500 {object} problem.Detail
// @Router /media/{key} [get]
func (r *V1) image(ctx *gin.Context) {
	key := ctx.Param("key")
	if r.v.Var(key, "uuid4") != nil {
		r.failure(ctx, entity.ErrInvalidInput)

		return
	}

	data, err := r.rb.Image(ctx.Request.Context(), key)
	if err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.Header("X-Content-Type-Options", "nosniff")
	ctx.Data(http.StatusOK, entity.JPEG, data)
}

func (r *V1) mediaURL(scene entity.MediaScene, id int64, key *string) *string {
	if key == nil || strings.HasPrefix(*key, "/v1/media/") {
		return key
	}

	obj := entity.MediaObject{Scene: scene, TargetID: id, Key: *key}
	if !obj.ValidKey(0) {
		return nil
	}

	url := r.mediaBase + "/" + *key

	return &url
}

func (r *V1) showLogo(org *entity.Organization) {
	if org != nil {
		org.Logo = r.mediaURL(entity.Logo, org.ID, org.Logo)
	}
}

func (r *V1) showAvatar(account *entity.Account) {
	account.Avatar = r.mediaURL(entity.Avatar, account.ID, account.Avatar)
}

// General profile edits may clear a reference, but only confirmation can set one.
func (r *V1) validClear(ctx *gin.Context, field json.RawMessage) bool {
	if field == nil {
		return true
	}

	var text string
	if json.Unmarshal(field, &text) != nil || strings.TrimSpace(text) != "" {
		r.failure(ctx, entity.ErrInvalidInput)

		return false
	}

	return true
}
