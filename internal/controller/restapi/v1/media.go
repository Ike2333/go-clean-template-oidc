package v1

import (
	"io"
	"net/http"

	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/request"
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/response"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/gin-gonic/gin"
)

const (
	_mediaPath    = "/v1/media/"
	_jpeg         = "image/jpeg"
	_uploadHeader = "X-Upload-Token"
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
		UploadURL: _mediaPath + t.Key, Method: http.MethodPut, ContentType: _jpeg,
		Headers: map[string]string{"Content-Type": _jpeg, _uploadHeader: t.Token}, ObjectKey: t.Key, ExpiresAt: t.ExpiresAt,
	})
}

// @Summary Upload a JPEG using its one-time credential
// @Tags media
// @Param key path string true "Object key"
// @Param X-Upload-Token header string true "Upload credential"
// @Accept jpeg
// @Success 204
// @Router /media/{key} [put]
func (r *V1) upload(ctx *gin.Context) {
	key := ctx.Param("key")

	token := ctx.GetHeader(_uploadHeader)
	if token == "" {
		r.failure(ctx, entity.ErrForbidden)

		return
	}

	if ctx.ContentType() != _jpeg || r.v.Var(key, "uuid4") != nil {
		r.failure(ctx, entity.ErrInvalidInput)

		return
	}

	data, err := io.ReadAll(http.MaxBytesReader(ctx.Writer, ctx.Request.Body, entity.MaxImageSize))
	if err != nil {
		r.failure(ctx, entity.ErrInvalidInput)

		return
	}

	if err := r.rb.StoreImage(ctx.Request.Context(), key, token, data); err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.Status(http.StatusNoContent)
}

// @Summary Publish the uploaded JPEG
// @Tags media
// @Security BearerAuth
// @Param request body request.ConfirmImage true "Object key"
// @Param id path int true "Organization ID"
// @Success 204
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
// @Router /me/avatar [delete]
// @Router /organization/{id}/logo [delete]
func (r *V1) removeImage(ctx *gin.Context, m *managementRequest) {
	r.attach(ctx, m, "")
}

func (r *V1) attach(ctx *gin.Context, m *managementRequest, key string) {
	if err := r.rb.Attach(ctx.Request.Context(), m.Actor, m.id, key, _mediaPath+key); err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.Status(http.StatusNoContent)
}

// @Summary Read a published avatar or logo
// @Tags media
// @Param key path string true "Object key"
// @Produce jpeg
// @Success 200 {file} file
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
	ctx.Data(http.StatusOK, _jpeg, data)
}
