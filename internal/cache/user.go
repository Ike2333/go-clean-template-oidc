package cache

import (
	"context"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
)

// Credential reads and session verification always go to the authoritative store.
type users struct {
	repo.UserRepo
	store *Store
}

func (s *Store) Users(next repo.UserRepo) repo.UserRepo { return &users{UserRepo: next, store: s} }

func (c *users) Store(ctx context.Context, user *entity.User) error {
	if err := c.UserRepo.Store(ctx, user); err != nil {
		return err
	}

	c.store.remember(ctx, user.Username)

	return c.store.invalidate(ctx, _access, nil)
}

func (c *users) ChangePassword(ctx context.Context, id int64, oldHash, newHash string) error {
	return c.store.invalidate(ctx, _access, c.UserRepo.ChangePassword(ctx, id, oldHash, newHash))
}

func (c *users) StartSession(ctx context.Context, user *entity.User, g *entity.Grant) error {
	return c.store.invalidate(ctx, _logs, c.UserRepo.StartSession(ctx, user, g))
}

func (c *users) RotateSession(ctx context.Context, digest string, g *entity.Grant) error {
	return c.store.invalidate(ctx, _logs, c.UserRepo.RotateSession(ctx, digest, g))
}

func (c *users) UsernameExists(ctx context.Context, name string) (bool, error) {
	return c.store.usernameExists(ctx, name, c.UserRepo.UsernameExists)
}
