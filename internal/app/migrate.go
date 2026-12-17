//go:build migrate

package app

import (
	"context"

	"github.com/evrone/go-clean-template/internal/repo/persistent/model"
	"gorm.io/gorm"
)

func runAutoMigrate(ctx context.Context, db *gorm.DB) error {
	return model.AutoMigrate(ctx, db)
}
