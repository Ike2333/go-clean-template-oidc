package cache

import (
	"context"
	"fmt"
	"strconv"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
)

type translations struct {
	repo.TranslationRepo
	store *Store
}

func (s *Store) Translations(next repo.TranslationRepo) repo.TranslationRepo {
	return &translations{TranslationRepo: next, store: s}
}
func historyScope(id int64) string { return "history:" + strconv.FormatInt(id, 10) }
func (c *translations) GetHistory(ctx context.Context, userID int64, limit, offset int) ([]entity.Translation, int, error) {
	result, err := load(ctx, c.store, historyScope(userID), fmt.Sprintf("%d:%d", limit, offset), func() (page[entity.Translation], error) {
		rows, total, err := c.TranslationRepo.GetHistory(ctx, userID, limit, offset)

		return page[entity.Translation]{Rows: rows, Total: total}, err
	})

	return result.Rows, result.Total, err
}

func (c *translations) Store(ctx context.Context, userID int64, t entity.Translation) error {
	return c.store.invalidate(ctx, historyScope(userID), c.TranslationRepo.Store(ctx, userID, t))
}
