// Package user implements the Postgres-backed User repository.
package user

import (
	"context"
	"errors"
	"fmt"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/repo/persistent/model"
	"github.com/evrone/go-clean-template/pkg/postgres"
	"gorm.io/gorm"
)

// Repo -.
type Repo struct {
	*postgres.Postgres
}

// New returns a User repository instrumented with OpenTelemetry tracing spans.
func New(pg *postgres.Postgres) repo.UserRepo {
	return newTraced(&Repo{pg})
}

// Store -.
func (r *Repo) Store(ctx context.Context, user *entity.User) error {
	record := model.SysUser{
		Username:     user.Username,
		Email:        &user.Email,
		PasswordHash: user.PasswordHash,
		CreatedAt:    user.CreatedAt,
		UpdatedAt:    user.UpdatedAt,
	}

	err := gorm.G[model.SysUser](r.DB).Create(ctx, &record)
	if err != nil {
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			return entity.ErrUserAlreadyExists
		}

		return fmt.Errorf("UserRepo - Store - gorm.Create: %w", err)
	}

	user.ID = record.ID

	return nil
}

// GetByID -.
func (r *Repo) GetByID(ctx context.Context, id int64) (entity.User, error) {
	return r.getUser(ctx, "id = ?", id)
}

// GetByEmail -.
func (r *Repo) GetByEmail(ctx context.Context, email string) (entity.User, error) {
	return r.getUser(ctx, "email = ?", email)
}

func (r *Repo) getUser(ctx context.Context, query string, value any) (entity.User, error) {
	record, err := gorm.G[model.SysUser](r.DB).Where(query, value).Where("status = ?", model.StatusEnabled).First(ctx)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return entity.User{}, entity.ErrUserNotFound
		}

		return entity.User{}, fmt.Errorf("UserRepo - getUser - gorm.First: %w", err)
	}

	return toEntity(&record), nil
}

func toEntity(record *model.SysUser) entity.User {
	user := entity.User{
		ID:           record.ID,
		Username:     record.Username,
		PasswordHash: record.PasswordHash,
		CreatedAt:    record.CreatedAt,
		UpdatedAt:    record.UpdatedAt,
	}

	if record.Email != nil {
		user.Email = *record.Email
	}

	return user
}
