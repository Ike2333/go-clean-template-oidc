// Package rbac persists the organization hierarchy, roles and permissions.
package rbac

import (
	"context"
	"fmt"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/repo/persistent/model"
	"github.com/evrone/go-clean-template/pkg/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type Repo struct{ db *gorm.DB }

func New(pg *postgres.Postgres) repo.RBACRepo { return newTraced(&Repo{db: pg.DB}) }

// Serialize hierarchy and grant changes across application instances.
func (r *Repo) write(ctx context.Context, fn func(*gorm.DB) error) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SELECT pg_advisory_xact_lock(hashtext('rbac.hierarchy'))").Error; err != nil {
			return err
		}

		return fn(tx)
	})
}

func (r *Repo) Initialize(ctx context.Context, hash string, codes []string) (bool, error) {
	var changed bool

	err := r.write(ctx, func(tx *gorm.DB) error {
		role, err := adminRole(tx, codes)
		if err != nil {
			return err
		}

		admin := model.SysUser{Username: entity.AdminUsername}
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("username = ?", admin.Username).FirstOrInit(&admin).Error; err != nil {
			return err
		}

		if err := syncPassword(tx, &admin, hash); err != nil {
			return err
		}

		changed = admin.DefaultPassword

		admin.Status = model.StatusEnabled
		if err := tx.Save(&admin).Error; err != nil {
			return err
		}

		return tx.Model(&admin).Omit("Roles.*").Association("Roles").Replace(role)
	})
	if err != nil {
		return false, fmt.Errorf("RBACRepo - Initialize: %w", err)
	}

	return changed, nil
}

func adminRole(tx *gorm.DB, codes []string) (*model.SysRole, error) {
	org := model.SysOrganization{Code: entity.GlobalCode, Name: "Global"}
	if err := tx.Where("code = ?", org.Code).FirstOrCreate(&org).Error; err != nil {
		return nil, err
	}

	entries := make([]model.APIPermission, len(codes))
	for i, code := range codes {
		entries[i].Code = code
	}

	if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&entries).Error; err != nil {
		return nil, err
	}

	var grants []model.APIPermission
	if err := tx.Where("code IN ?", codes).Find(&grants).Error; err != nil {
		return nil, err
	}

	description := "root admin"

	role := model.SysRole{Code: entity.AdminRole, Name: "Administrator", Description: &description, OrganizationID: org.ID}
	if err := tx.Where("code = ?", role.Code).FirstOrInit(&role).Error; err != nil {
		return nil, err
	}

	role.Status = model.StatusEnabled

	role.DisabledByOrg = false
	if err := tx.Save(&role).Error; err != nil {
		return nil, err
	}

	if err := tx.Model(&role).Omit("Permissions.*").Association("Permissions").Append(grants); err != nil {
		return nil, err
	}

	return &role, nil
}

func syncPassword(tx *gorm.DB, admin *model.SysUser, hash string) error {
	if admin.ID == 0 {
		alias := "Administrator"
		admin.Alias = &alias
		admin.DefaultPassword = true
	}

	if !admin.DefaultPassword {
		return nil
	}

	admin.PasswordHash = hash

	return tx.Where("user_id = ?", admin.ID).Delete(&model.Session{}).Error
}
