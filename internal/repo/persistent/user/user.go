// Package user implements the Postgres-backed User repository.
package user

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/repo/persistent/model"
	"github.com/evrone/go-clean-template/pkg/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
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

func session(g *entity.Grant, family string) *model.Session {
	return &model.Session{ID: g.ID, Family: family, Digest: g.Digest, UserID: g.UserID, ExpiresAt: g.ExpiresAt, Deadline: g.Deadline}
}

func (r *Repo) StartSession(ctx context.Context, user *entity.User, grant *entity.Grant) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var current model.SysUser
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&current, user.ID).Error; err != nil {
			return err
		}

		if current.Status != model.StatusEnabled || current.PasswordHash != user.PasswordHash {
			return entity.ErrInvalidCredentials
		}

		if err := tx.Where("deadline <= ?", time.Now()).Delete(&model.Session{}).Error; err != nil {
			return err
		}

		return tx.Create(session(grant, grant.ID)).Error
	})
}

func (r *Repo) RotateSession(ctx context.Context, digest string, grant *entity.Grant) error {
	var rejected bool

	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var (
			old  model.Session
			user model.SysUser
		)

		owner := tx.Model(&model.Session{}).Select("user_id").Where("digest = ?", digest)
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = (?) AND status = ?", owner, model.StatusEnabled).First(&user).Error; err != nil {
			return err
		}

		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("digest = ?", digest).First(&old).Error; err != nil {
			return err
		}

		if old.Spent || !time.Now().Before(old.ExpiresAt) {
			// Commit the revocation before reporting replay to the caller.
			rejected = true

			return tx.Where("family = ?", old.Family).Delete(&model.Session{}).Error
		}

		grant.UserID = user.ID

		grant.Deadline = old.Deadline
		if grant.ExpiresAt.After(old.Deadline) {
			grant.ExpiresAt = old.Deadline
		}

		if err := tx.Model(&old).Update("spent", true).Error; err != nil {
			return err
		}

		return tx.Create(session(grant, old.Family)).Error
	})
	if errors.Is(err, gorm.ErrRecordNotFound) || (err == nil && rejected) {
		return entity.ErrInvalidCredentials
	}

	return err
}

func (r *Repo) RevokeSession(ctx context.Context, digest, id string) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var families []string
		if err := tx.Model(&model.Session{}).Clauses(clause.Locking{Strength: "UPDATE"}).Where("digest = ? OR id = ?", digest, id).Order("id").Pluck("family", &families).Error; err != nil {
			return err
		}

		return tx.Where("family IN ?", families).Delete(&model.Session{}).Error
	})
}

func (r *Repo) SessionActive(ctx context.Context, userID int64, id string) (bool, error) {
	count, err := gorm.G[model.Session](r.DB).Where("id = ? AND user_id = ? AND expires_at > ?", id, userID, time.Now()).Count(ctx, "*")

	return count > 0, err
}
