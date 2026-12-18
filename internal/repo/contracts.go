// Package repo implements application outer layer logic. Each logic group in own file.
package repo

import (
	"context"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
)

//go:generate go tool mockgen -source=contracts.go -destination=../usecase/mocks_repo_test.go -package=usecase_test

type (
	MonitorRepo interface {
		VisitorRepo
		Record(ctx context.Context, event entity.Sample) error
		Window(ctx context.Context, to time.Time) (*entity.Window, error)
		Counters(ctx context.Context, now time.Time) (*entity.Overview, error)
		Frequency(ctx context.Context, now time.Time) ([]entity.Frequency, error)
		Hotspots(ctx context.Context, start time.Time) ([]entity.Hotspot, error)
	}

	VisitorRepo interface {
		PriorTotal(ctx context.Context, before time.Time) (*int64, error)
		Archive(ctx context.Context, hours []entity.Visit) error
		Hours(ctx context.Context, from, to time.Time) ([]entity.Visit, error)
	}

	RBACRepo interface {
		UsernameExists(ctx context.Context, name string) (bool, error)
		Reserve(ctx context.Context, ticket *entity.Upload) error
		StoreImage(ctx context.Context, key, digest string, data []byte) error
		Image(ctx context.Context, key string) ([]byte, error)
		Attach(ctx context.Context, owner, orgID int64, key, url string) error
		Directory(ctx context.Context) (*entity.Directory, error)
		Account(ctx context.Context, id int64) (*entity.Account, error)
		Accounts(ctx context.Context, query *entity.Query) (*entity.Page[entity.Account], error)
		Logs(ctx context.Context, query *entity.Query) (*entity.Page[entity.LoginLog], error)
		Mutate(ctx context.Context, fn func(RBACRepo) error) error
		SaveOrganization(ctx context.Context, org *entity.Organization, cascade bool) error
		SaveRole(ctx context.Context, role *entity.Role) error
		SaveAccount(ctx context.Context, account *entity.Account, hash, creator string) error
		Remove(ctx context.Context, kind string, ids []int64) error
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
		UsernameExists(ctx context.Context, name string) (bool, error)
		WalkUsernames(ctx context.Context, visit func(string) error) error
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
