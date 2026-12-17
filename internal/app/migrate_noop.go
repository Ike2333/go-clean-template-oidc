//go:build !migrate

package app

import (
	"context"

	"gorm.io/gorm"
)

func runAutoMigrate(_ context.Context, _ *gorm.DB) error {
	return nil
}
