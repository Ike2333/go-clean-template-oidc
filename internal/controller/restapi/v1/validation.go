package v1

import (
	"errors"
	"fmt"
	"net/http"
	"reflect"
	"strings"

	"github.com/evrone/go-clean-template/internal/controller/restapi/problem"
	"github.com/gin-gonic/gin"
	"github.com/go-playground/validator/v10"
)

func newValidator() *validator.Validate {
	v := validator.New(validator.WithRequiredStructEnabled())
	v.RegisterTagNameFunc(func(f reflect.StructField) string {
		name, _, _ := strings.Cut(f.Tag.Get("json"), ",")
		if name == "" {
			name, _, _ = strings.Cut(f.Tag.Get("form"), ",")
		}

		return name
	})

	return v
}

func (r *V1) bind(ctx *gin.Context, dst any) bool {
	if err := ctx.ShouldBindJSON(dst); err != nil {
		problem.Abort(ctx, http.StatusBadRequest, "invalid JSON request body")

		return false
	}

	return r.validate(ctx, dst)
}

func (r *V1) bindQuery(ctx *gin.Context, dst any) bool {
	if err := ctx.ShouldBindQuery(dst); err != nil {
		problem.Abort(ctx, http.StatusBadRequest, "invalid query parameters")

		return false
	}

	return r.validate(ctx, dst)
}

func (r *V1) validate(ctx *gin.Context, dst any) bool {
	if err := r.v.Struct(dst); err != nil {
		problem.Abort(ctx, http.StatusBadRequest, validationDetail(err))

		return false
	}

	return true
}

// Only report the field name and the rule declared on its DTO. Never echo input values.
func validationDetail(err error) string {
	fields, ok := errors.AsType[validator.ValidationErrors](err)
	if !ok || len(fields) == 0 {
		return "invalid request"
	}

	first := fields[0]
	switch first.Tag() {
	case "required":
		return first.Field() + " is required"
	case "required_without":
		return first.Field() + " is required when " + first.Param() + " is missing"
	case "email":
		return first.Field() + " must be a valid email address"
	case "oneof":
		return first.Field() + " must be one of " + strings.Join(strings.Fields(first.Param()), ", ")
	default:
		return fmt.Sprintf("%s failed validation (%s=%s)", first.Field(), first.Tag(), first.Param())
	}
}
