// Package rbac implements organization and role access rules.
package rbac

import (
	"context"
	"fmt"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

type UseCase struct {
	repo    repo.RBACRepo
	catalog []entity.Permission
}

func New(r repo.RBACRepo, catalog []entity.Permission) usecase.RBAC {
	return newTraced(&UseCase{repo: r, catalog: catalog})
}

// Initialize returns a one-time password only after the seed transaction commits.
func (uc *UseCase) Initialize(ctx context.Context) (string, error) {
	password := uuid.NewString()

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return "", fmt.Errorf("RBAC - Initialize - bcrypt: %w", err)
	}

	codes := make([]string, len(uc.catalog))
	for i, p := range uc.catalog {
		codes[i] = p.Code
	}

	changed, err := uc.repo.Initialize(ctx, string(hash), codes)
	if err != nil {
		return "", fmt.Errorf("RBAC - Initialize - repo: %w", err)
	}

	if !changed {
		return "", nil
	}

	return password, nil
}
