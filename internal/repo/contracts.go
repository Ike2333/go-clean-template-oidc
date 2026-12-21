// Package repo implements application outer layer logic. Each logic group in own file.
package repo

import (
	"context"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
)

//go:generate go tool mockgen -source=contracts.go -destination=../usecase/mocks_repo_test.go -package=usecase_test

type (
	ProviderRepo interface {
		List(ctx context.Context) ([]entity.Provider, error)
		Find(ctx context.Context, id string) (*entity.Provider, error)
		Save(ctx context.Context, p *entity.Provider, create bool) error
		Delete(ctx context.Context, id string) error
	}

	LoginStore interface {
		SaveSignIn(ctx context.Context, key string, attempt *entity.SignIn) error
		TakeSignIn(ctx context.Context, key string) (*entity.SignIn, error)
	}

	IdentityProvider interface {
		Start(ctx context.Context, p *entity.Provider, state string, attempt *entity.SignIn) (string, error)
		Exchange(ctx context.Context, p *entity.Provider, code string, attempt *entity.SignIn) (*entity.Identity, error)
	}
	MediaStorage interface {
		Initialize(ctx context.Context) error
		Presign(ctx context.Context, obj *entity.MediaObject, ttl time.Duration) (*entity.Upload, error)
		Matches(ctx context.Context, obj *entity.MediaObject) (bool, error)
		Delete(ctx context.Context, keys []string) (map[string]bool, error)
	}

	MediaQueue interface {
		Register(ctx context.Context, obj *entity.MediaObject, deadline time.Time) error
		Pending(ctx context.Context, obj *entity.MediaObject) (int64, error)
		Confirmed(ctx context.Context, obj *entity.MediaObject) error
		Invalidate(ctx context.Context, obj *entity.MediaObject) error
		Schedule(ctx context.Context, obj *entity.MediaObject) error
		Claim(ctx context.Context, limit int) ([]entity.MediaObject, error)
		Acknowledge(ctx context.Context, items []entity.MediaObject) error
	}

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
		Attach(ctx context.Context, obj *entity.MediaObject) error
		References(ctx context.Context, scene entity.MediaScene, ids []int64) (map[int64]string, error)
		UsernameExists(ctx context.Context, name string) (bool, error)

		Image(ctx context.Context, key string) ([]byte, error)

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
		GetByIdentity(ctx context.Context, identity *entity.Identity) (entity.User, error)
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

// Hydra handles relying parties and browser interactions.
type Hydra interface {
	Clients(ctx context.Context, token string) (*entity.OIDCPage, error)
	Client(ctx context.Context, id string) (*entity.OIDCClient, error)
	SaveClient(ctx context.Context, client *entity.OIDCClient, create bool) (*entity.OIDCClient, error)
	DeleteClient(ctx context.Context, id string) error
	Authorization(ctx context.Context, stage, challenge string) (*entity.Authorization, error)
	Decide(ctx context.Context, decision *entity.Decision) (string, error)
	Revoke(ctx context.Context, sid, subject string) error
}
