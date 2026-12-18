// Package usecase implements application business logic. Each logic group in own file.
package usecase

import (
	"context"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
)

//go:generate go tool mockgen -source=contracts.go -destination=./mocks_usecase_test.go -package=usecase_test

type (
	Monitor interface {
		Record(ctx context.Context, event entity.Sample) error
		Archive(ctx context.Context) error
		History(ctx context.Context, hours int) (*entity.History, error)
		Overview(ctx context.Context, tracked int) (*entity.Overview, error)
		Runtime(ctx context.Context) (*entity.Runtime, error)
		Frequency(ctx context.Context) ([]entity.Frequency, error)
		Hotspots(ctx context.Context, start time.Time) ([]entity.Hotspot, error)
	}

	RBAC interface {
		Reserve(ctx context.Context, access *entity.Access, orgID int64, size int) (*entity.Upload, error)
		StoreImage(ctx context.Context, key, token string, data []byte) error
		Image(ctx context.Context, key string) ([]byte, error)
		Attach(ctx context.Context, actor entity.Actor, orgID int64, key, url string) error
		Authorize(ctx context.Context, actor entity.Actor) (*entity.Access, error)
		Users(ctx context.Context, a *entity.Access, q *entity.Query) (*entity.Page[entity.Account], error)
		User(ctx context.Context, a *entity.Access, id int64) (*entity.Account, error)
		Logs(ctx context.Context, q *entity.Query) (*entity.Page[entity.LoginLog], error)
		Organization(ctx context.Context, actor entity.Actor, in *entity.OrganizationChange) (*entity.Organization, error)
		Role(ctx context.Context, actor entity.Actor, in *entity.Role) (*entity.Role, error)
		Account(ctx context.Context, actor entity.Actor, in *entity.AccountChange) (*entity.Account, error)
		Remove(ctx context.Context, actor entity.Actor, ids []int64) error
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
