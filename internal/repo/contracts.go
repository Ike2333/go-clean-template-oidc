// Package repo implements application outer layer logic. Each logic group in own file.
package repo

import (
	"context"

	"github.com/evrone/go-clean-template/internal/entity"
)

//go:generate go tool mockgen -source=contracts.go -destination=../usecase/mocks_repo_test.go -package=usecase_test

type (
	RBACRepo interface {
		Initialize(ctx context.Context, hash string, codes []string) (bool, error)
	}

	// TranslationRepo -.
	TranslationRepo interface {
		Store(ctx context.Context, userID int64, t entity.Translation) error
		GetHistory(ctx context.Context, userID int64, limit, offset int) ([]entity.Translation, int, error)
	}

	// TranslationWebAPI -.
	TranslationWebAPI interface {
		Translate(ctx context.Context, t entity.Translation) (entity.Translation, error)
	}

	// UserRepo -.
	UserRepo interface {
		GetByUsername(ctx context.Context, name string) (entity.User, error)
		ChangePassword(ctx context.Context, id int64, oldHash, newHash string) error
		StartSession(ctx context.Context, user *entity.User, grant *entity.Grant) error
		RotateSession(ctx context.Context, digest string, grant *entity.Grant) error
		RevokeSession(ctx context.Context, digest, id string) error
		SessionActive(ctx context.Context, userID int64, id string) (bool, error)
		Store(ctx context.Context, user *entity.User) error
		GetByID(ctx context.Context, id int64) (entity.User, error)
		GetByEmail(ctx context.Context, email string) (entity.User, error)
	}

	// TaskRepo -.
	TaskRepo interface {
		Store(ctx context.Context, task *entity.Task) error
		GetByID(ctx context.Context, userID int64, taskID string) (entity.Task, error)
		List(ctx context.Context, userID int64, filter TaskFilter) ([]entity.Task, int, error)
		Update(ctx context.Context, task *entity.Task) error
		Delete(ctx context.Context, userID int64, taskID string) error
	}

	// TaskFilter -.
	TaskFilter struct {
		Status *entity.TaskStatus
		Limit  int
		Offset int
	}
)
