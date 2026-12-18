// Package usecase implements application business logic. Each logic group in own file.
package usecase

import (
	"context"

	"github.com/evrone/go-clean-template/internal/entity"
)

//go:generate go tool mockgen -source=contracts.go -destination=./mocks_usecase_test.go -package=usecase_test

type (
	RBAC interface {
		Initialize(ctx context.Context) (string, error)
	}

	// Translation -.
	Translation interface {
		Translate(ctx context.Context, userID int64, t entity.Translation) (entity.Translation, error)
		History(ctx context.Context, userID int64, limit, offset int) (entity.TranslationHistory, error)
	}

	// User -.
	User interface {
		UsernameAvailable(ctx context.Context, username string) (bool, error)
		ChangePassword(ctx context.Context, id int64, oldPassword, newPassword string) error
		Refresh(ctx context.Context, token string, client entity.Client) (entity.Tokens, error)
		Logout(ctx context.Context, token, access string) error
		Authenticate(ctx context.Context, access string) (int64, error)
		Register(ctx context.Context, username, email, password string) (entity.User, error)
		Login(ctx context.Context, login *entity.Login) (entity.Tokens, error)
		GetUser(ctx context.Context, userID int64) (entity.User, error)
	}

	// Task -.
	Task interface {
		Create(ctx context.Context, userID int64, title, description string) (entity.Task, error)
		Get(ctx context.Context, userID int64, taskID string) (entity.Task, error)
		List(ctx context.Context, userID int64, status *entity.TaskStatus, limit, offset int) ([]entity.Task, int, error)
		Update(ctx context.Context, userID int64, taskID, title, description string) (entity.Task, error)
		Transition(ctx context.Context, userID int64, taskID string, newStatus entity.TaskStatus) (entity.Task, error)
		Delete(ctx context.Context, userID int64, taskID string) error
	}
)
