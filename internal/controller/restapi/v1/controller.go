package v1

import (
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/go-playground/validator/v10"
)

// V1 -.
type V1 struct {
	federation   usecase.Federation
	oidc         usecase.OIDC
	oidcLifetime int
	mediaBase    string
	monitor      usecase.Monitor
	tracked      int
	rb           usecase.RBAC
	t            usecase.Translation
	u            usecase.User
	tk           usecase.Task
	l            logger.Interface
	v            *validator.Validate
}
