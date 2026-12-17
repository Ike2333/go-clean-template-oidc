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

// GetHistory -.
func (r *Repo) GetHistory(ctx context.Context, userID string) ([]entity.Translation, error) {
	rows, err := gorm.G[model.History](r.DB).Where("user_id = ?", userID).Find(ctx)
	if err != nil {
		return nil, fmt.Errorf("TranslationRepo - GetHistory - gorm.Find: %w", err)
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

	return entities, nil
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
