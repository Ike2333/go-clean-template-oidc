package persistent

import (
	"context"
	"fmt"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/repo/persistent/model"
	"github.com/evrone/go-clean-template/pkg/postgres"
	"gorm.io/gorm"
)

// Repo -.
type Repo struct {
	*postgres.Postgres
}

// New returns a Translation repository instrumented with OpenTelemetry tracing spans.
func New(pg *postgres.Postgres) repo.TranslationRepo {
	return newTraced(&Repo{pg})
}

// GetHistory returns the requested translations and the count before pagination.
func (r *Repo) GetHistory(ctx context.Context, userID string, limit, offset int) ([]entity.Translation, int, error) {
	query := gorm.G[model.History](r.DB).Where("user_id = ?", userID)

	total, err := query.Count(ctx, "*")
	if err != nil {
		return nil, 0, fmt.Errorf("TranslationRepo - GetHistory - gorm.Count: %w", err)
	}

	rows, err := query.Order("created_at DESC, id DESC").Limit(limit).Offset(offset).Find(ctx)
	if err != nil {
		return nil, 0, fmt.Errorf("TranslationRepo - GetHistory - gorm.Find: %w", err)
	}

	entities := make([]entity.Translation, 0, len(rows))
	for i := range rows {
		entities = append(entities, entity.Translation{
			Source:      rows[i].Source,
			Destination: rows[i].Destination,
			Original:    rows[i].Original,
			Translation: rows[i].Translation,
		})
	}

	return entities, int(total), nil
}

// Store -.
func (r *Repo) Store(ctx context.Context, userID string, t entity.Translation) error {
	record := model.History{
		UserID:      userID,
		Source:      t.Source,
		Destination: t.Destination,
		Original:    t.Original,
		Translation: t.Translation,
	}

	err := gorm.G[model.History](r.DB).Create(ctx, &record)
	if err != nil {
		return fmt.Errorf("TranslationRepo - Store - gorm.Create: %w", err)
	}

	return nil
}
