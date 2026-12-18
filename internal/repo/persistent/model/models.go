// Package model defines GORM persistence models for PostgreSQL.
package model

import (
	"context"
	"fmt"

	"gorm.io/gorm"
)

// All returns all GORM models ordered so parent tables precede foreign-key dependents.
func All() []any {
	return []any{
		&APIPermission{},
		&SysOrganization{},
		&SysRole{},
		&SysUser{},
		&Media{},
		&Session{},
		&LoginLog{},
		&VisitorHour{},
		&Task{},
		&History{},
	}
}

// AutoMigrate creates or updates database tables, constraints, and indexes from GORM models.
func AutoMigrate(ctx context.Context, db *gorm.DB) error {
	if err := db.WithContext(ctx).AutoMigrate(All()...); err != nil {
		return fmt.Errorf("model - AutoMigrate: %w", err)
	}

	return nil
}
