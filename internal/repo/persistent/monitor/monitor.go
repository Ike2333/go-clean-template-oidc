// Package monitor persists closed UTC buckets.
package monitor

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

type Repo struct{ *postgres.Postgres }

func New(pg *postgres.Postgres) repo.VisitorRepo { return newTraced(&Repo{pg}) }

func (r *Repo) Archive(ctx context.Context, hours []entity.Visit) error {
	rows := make([]model.VisitorHour, 0, len(hours))
	for _, h := range hours {
		if h.Visits > 0 {
			rows = append(rows, model.VisitorHour{HourStart: h.Start, Visits: h.Visits, TotalVisitors: h.Total})
		}
	}

	if len(rows) == 0 {
		return nil
	}

	if err := r.DB.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).Create(&rows).Error; err != nil {
		return fmt.Errorf("VisitorRepo - Archive: %w", err)
	}

	return nil
}

func (r *Repo) Hours(ctx context.Context, from, to time.Time) ([]entity.Visit, error) {
	rows, err := gorm.G[model.VisitorHour](r.DB).Where("hour_start >= ? AND hour_start < ?", from, to).Order("hour_start").Find(ctx)
	if err != nil {
		return nil, fmt.Errorf("VisitorRepo - Hours: %w", err)
	}

	result := make([]entity.Visit, len(rows))
	for i, h := range rows {
		result[i] = entity.Visit{Start: h.HourStart.UTC(), Visits: h.Visits, Total: h.TotalVisitors}
	}

	return result, nil
}

func (r *Repo) PriorTotal(ctx context.Context, before time.Time) (*int64, error) {
	row, err := gorm.G[model.VisitorHour](r.DB).Select("total_visitors").Where("hour_start < ?", before).Order("hour_start DESC").First(ctx)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}

	if err != nil {
		return nil, fmt.Errorf("VisitorRepo - PriorTotal: %w", err)
	}

	return &row.TotalVisitors, nil
}
