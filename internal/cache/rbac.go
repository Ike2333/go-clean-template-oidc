package cache

import (
	"context"
	"fmt"
	"strconv"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/google/uuid"
)

type access struct {
	repo.RBACRepo
	store *Store
}

func (s *Store) RBAC(next repo.RBACRepo) repo.RBACRepo { return &access{RBACRepo: next, store: s} }

func (c *access) Directory(ctx context.Context) (*entity.Directory, error) {
	return load(ctx, c.store, _access, "directory", func() (*entity.Directory, error) { return c.RBACRepo.Directory(ctx) })
}

func (c *access) Account(ctx context.Context, id int64) (*entity.Account, error) {
	return load(ctx, c.store, _access, "account:"+strconv.FormatInt(id, 10), func() (*entity.Account, error) { return c.RBACRepo.Account(ctx, id) })
}

func (c *access) Accounts(ctx context.Context, q *entity.Query) (*entity.Page[entity.Account], error) {
	return load(ctx, c.store, _access, "users:"+queryKey(q), func() (*entity.Page[entity.Account], error) { return c.RBACRepo.Accounts(ctx, q) })
}

func (c *access) Logs(ctx context.Context, q *entity.Query) (*entity.Page[entity.LoginLog], error) {
	return load(ctx, c.store, _logs, queryKey(q), func() (*entity.Page[entity.LoginLog], error) { return c.RBACRepo.Logs(ctx, q) })
}

func (c *access) Initialize(ctx context.Context, hash string, codes []string) (bool, error) {
	changed, err := c.RBACRepo.Initialize(ctx, hash, codes)

	return changed, c.store.invalidate(ctx, _access, err)
}

// Recheck grants using the locked transaction. Fence the old generation before
// commit, then allow fills again only if a later writer has not taken over.
func (c *access) Mutate(ctx context.Context, fn func(repo.RBACRepo) error) error {
	marker := _pending + uuid.NewString()
	key := c.store.scopeKey(_access)

	err := c.RBACRepo.Mutate(ctx, func(tx repo.RBACRepo) error {
		if err := fn(&accessTx{RBACRepo: tx, store: c.store}); err != nil {
			return err
		}

		if err := c.store.db.Set(ctx, key, marker, c.store.ttl).Err(); err != nil {
			return fmt.Errorf("cache - fence grants: %w", err)
		}

		return nil
	})
	if err != nil {
		return err
	}

	const release = "if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0"
	if err := c.store.db.Eval(context.WithoutCancel(ctx), release, []string{key}, marker).Err(); err != nil {
		c.store.log.Warn("Cache bypass remains active: %v", err)
	}

	return c.store.invalidate(ctx, _logs, nil)
}

func (c *access) Image(ctx context.Context, key string) ([]byte, error) {
	return load(ctx, c.store, _access, "media:"+key, func() ([]byte, error) { return c.RBACRepo.Image(ctx, key) })
}

// Only username checks use the filter in a write transaction. All grant
// and membership decisions still use the transaction's database snapshot.
type accessTx struct {
	repo.RBACRepo
	store *Store
}

func (c *accessTx) UsernameExists(ctx context.Context, name string) (bool, error) {
	return c.store.usernameExists(ctx, name, c.RBACRepo.UsernameExists)
}

func (c *accessTx) SaveAccount(ctx context.Context, a *entity.Account, hash, creator string) error {
	creating := a.ID == 0
	if err := c.RBACRepo.SaveAccount(ctx, a, hash, creator); err != nil {
		return err
	}

	if creating {
		// A rollback may leave a false positive, always confirmed against SQL.
		c.store.remember(ctx, a.Username)
	}

	return nil
}
