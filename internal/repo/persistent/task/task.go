// Package task implements the Postgres-backed Task repository.
package task

import (
	"context"
	"errors"
	"fmt"
	"math"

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

// New returns a Task repository instrumented with OpenTelemetry tracing spans.
func New(pg *postgres.Postgres) repo.TaskRepo {
	return newTraced(&Repo{pg})
}

// Store -.
func (r *Repo) Store(ctx context.Context, task *entity.Task) error {
	record := model.Task{
		ID:          task.ID,
		UserID:      task.UserID,
		Title:       task.Title,
		Description: task.Description,
		Status:      string(task.Status),
		CreatedAt:   task.CreatedAt,
		UpdatedAt:   task.UpdatedAt,
	}

	err := gorm.G[model.Task](r.DB).Create(ctx, &record)
	if err != nil {
		return fmt.Errorf("TaskRepo - Store - gorm.Create: %w", err)
	}

	return nil
}

// GetByID -.
func (r *Repo) GetByID(ctx context.Context, userID, taskID string) (entity.Task, error) {
	record, err := gorm.G[model.Task](r.DB).Where("id = ?", taskID).First(ctx)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return entity.Task{}, entity.ErrTaskNotFound
		}

		return entity.Task{}, fmt.Errorf("TaskRepo - GetByID - gorm.First: %w", err)
	}

	if record.UserID != userID {
		return entity.Task{}, entity.ErrTaskForbidden
	}

	return toEntity(&record), nil
}

// List -.
func (r *Repo) List(ctx context.Context, userID string, filter repo.TaskFilter) ([]entity.Task, int, error) {
	total, err := r.listQuery(userID, filter).Count(ctx, "*")
	if err != nil {
		return nil, 0, fmt.Errorf("TaskRepo - List - gorm.Count: %w", err)
	}

	rows, err := r.listQuery(userID, filter).
		Order("created_at DESC").
		Limit(safeUint64ToInt(filter.Limit)).
		Offset(safeUint64ToInt(filter.Offset)).
		Find(ctx)
	if err != nil {
		return nil, 0, fmt.Errorf("TaskRepo - List - gorm.Find: %w", err)
	}

	tasks := make([]entity.Task, 0, len(rows))
	for i := range rows {
		tasks = append(tasks, toEntity(&rows[i]))
	}

	return tasks, int(total), nil
}

// Update -.
func (r *Repo) Update(ctx context.Context, task *entity.Task) error {
	rowsAffected, err := gorm.G[model.Task](r.DB).
		Where("id = ? AND user_id = ?", task.ID, task.UserID).
		Select("title", "description", "status", "updated_at").
		Updates(ctx, model.Task{
			Title:       task.Title,
			Description: task.Description,
			Status:      string(task.Status),
			UpdatedAt:   task.UpdatedAt,
		})
	if err != nil {
		return fmt.Errorf("TaskRepo - Update - gorm.Updates: %w", err)
	}

	if rowsAffected == 0 {
		return entity.ErrTaskNotFound
	}

	return nil
}

// Delete -.
func (r *Repo) Delete(ctx context.Context, userID, taskID string) error {
	rowsAffected, err := gorm.G[model.Task](r.DB).
		Where("id = ? AND user_id = ?", taskID, userID).
		Delete(ctx)
	if err != nil {
		return fmt.Errorf("TaskRepo - Delete - gorm.Delete: %w", err)
	}

	if rowsAffected == 0 {
		return entity.ErrTaskNotFound
	}

	return nil
}

func (r *Repo) listQuery(userID string, filter repo.TaskFilter) gorm.ChainInterface[model.Task] {
	query := gorm.G[model.Task](r.DB).Where("user_id = ?", userID)
	if filter.Status != nil {
		query = query.Where("status = ?", string(*filter.Status))
	}

	return query
}

func toEntity(record *model.Task) entity.Task {
	return entity.Task{
		ID:          record.ID,
		UserID:      record.UserID,
		Title:       record.Title,
		Description: record.Description,
		Status:      entity.TaskStatus(record.Status),
		CreatedAt:   record.CreatedAt,
		UpdatedAt:   record.UpdatedAt,
	}
}

func safeUint64ToInt(v uint64) int {
	if v > math.MaxInt {
		return math.MaxInt
	}

	return int(v)
}
