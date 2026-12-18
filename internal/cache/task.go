package cache

import (
	"context"
	"strconv"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
)

type tasks struct {
	repo.TaskRepo
	store *Store
}

func (s *Store) Tasks(next repo.TaskRepo) repo.TaskRepo { return &tasks{TaskRepo: next, store: s} }

func taskScope(id int64) string { return "tasks:" + strconv.FormatInt(id, 10) }

func (c *tasks) GetByID(ctx context.Context, userID int64, id string) (entity.Task, error) {
	return load(ctx, c.store, taskScope(userID), "item:"+id, func() (entity.Task, error) { return c.TaskRepo.GetByID(ctx, userID, id) })
}

func (c *tasks) List(ctx context.Context, userID int64, filter repo.TaskFilter) ([]entity.Task, int, error) {
	result, err := load(ctx, c.store, taskScope(userID), "list:"+queryKey(filter), func() (page[entity.Task], error) {
		rows, total, err := c.TaskRepo.List(ctx, userID, filter)

		return page[entity.Task]{Rows: rows, Total: total}, err
	})

	return result.Rows, result.Total, err
}

func (c *tasks) Store(ctx context.Context, item *entity.Task) error {
	return c.store.invalidate(ctx, taskScope(item.UserID), c.TaskRepo.Store(ctx, item))
}

func (c *tasks) Update(ctx context.Context, item *entity.Task) error {
	return c.store.invalidate(ctx, taskScope(item.UserID), c.TaskRepo.Update(ctx, item))
}

func (c *tasks) Delete(ctx context.Context, userID int64, id string) error {
	return c.store.invalidate(ctx, taskScope(userID), c.TaskRepo.Delete(ctx, userID, id))
}
