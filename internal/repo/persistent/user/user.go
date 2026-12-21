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
		PasswordHash: user.PasswordHash,
		CreatedAt:    user.CreatedAt,
		UpdatedAt:    user.UpdatedAt,
	}

	if user.Email != "" {
		record.Email = &user.Email
	}

	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		err := gorm.G[model.SysUser](tx).Create(ctx, &record)
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			return entity.ErrUserAlreadyExists
		}

		if err != nil || user.Identity == nil {
			return err
		}

		link := model.Identity{Issuer: user.Identity.Issuer, Subject: user.Identity.Subject, UserID: record.ID}

		err = gorm.G[model.Identity](tx).Create(ctx, &link)
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			return entity.ErrInvalidCredentials
		}

		return err
	})
	if err != nil {
		return fmt.Errorf("UserRepo - Store: %w", err)
	}

	user.ID = record.ID

	return nil
}

func (r *Repo) GetByIdentity(ctx context.Context, identity *entity.Identity) (entity.User, error) {
	owner := r.DB.Model(&model.Identity{}).Select("user_id").Where("issuer = ? AND subject = ?", identity.Issuer, identity.Subject)

	row, err := gorm.G[model.SysUser](r.DB).Where("id = (?)", owner).First(ctx)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return entity.User{}, entity.ErrUserNotFound
	}

	if err != nil {
		return entity.User{}, fmt.Errorf("UserRepo - GetByIdentity: %w", err)
	}

	return toEntity(&row), nil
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
		Disabled:     record.Status == model.StatusDisabled,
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

		method := "LOGIN"
		if user.Identity != nil {
			method = "OIDC"
		}

		return saveGrant(tx, grant, grant.ID, current.Username, method)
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

		return saveGrant(tx, grant, old.Family, user.Username, "REFRESH_TOKEN")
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

func saveGrant(tx *gorm.DB, grant *entity.Grant, family, username, method string) error {
	if err := tx.Create(session(grant, family)).Error; err != nil {
		return err
	}

	return tx.Create(&model.LoginLog{UserID: grant.UserID, Username: username, LoginMethod: method, IP: grant.Client.IP, UserAgent: grant.Client.Agent}).Error
}

func (r *Repo) GetByUsername(ctx context.Context, name string) (entity.User, error) {
	row, err := gorm.G[model.SysUser](r.DB).Where("username = ?", name).First(ctx)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return entity.User{}, entity.ErrUserNotFound
	}

	if err != nil {
		return entity.User{}, fmt.Errorf("UserRepo - GetByUsername: %w", err)
	}

	return toEntity(&row), nil
}

func (r *Repo) ChangePassword(ctx context.Context, id int64, oldHash, newHash string) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		result := tx.Model(&model.SysUser{}).Where("id = ? AND password_hash = ? AND status = ?", id, oldHash, model.StatusEnabled).Updates(map[string]any{"password_hash": newHash, "default_password": false, "version": gorm.Expr("version+1")})
		if result.Error != nil {
			return result.Error
		}

		if result.RowsAffected == 0 {
			return entity.ErrConflict
		}

		return tx.Where("user_id = ?", id).Delete(&model.Session{}).Error
	})
}

func (r *Repo) UsernameExists(ctx context.Context, name string) (bool, error) {
	n, err := gorm.G[model.SysUser](r.DB).Where("username = ?", name).Count(ctx, "id")
	if err != nil {
		return false, fmt.Errorf("userRepo - UsernameExists: %w", err)
	}

	return n != 0, nil
}

// WalkUsernames streams only the indexed column, without materializing user records.
func (r *Repo) WalkUsernames(ctx context.Context, visit func(string) error) error {
	rows, err := r.DB.WithContext(ctx).Model(&model.SysUser{}).Select("username").Rows()
	if err != nil {
		return fmt.Errorf("UserRepo - WalkUsernames: %w", err)
	}
	defer rows.Close()

	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return fmt.Errorf("UserRepo - WalkUsernames - scan: %w", err)
		}

		if err := visit(name); err != nil {
			return err
		}
	}

	return rows.Err()
}
