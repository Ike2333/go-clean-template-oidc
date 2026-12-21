package cache

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/redis/go-redis/v9"
)

const _signIn = "oidc:signin:"

func (s *Store) SaveSignIn(ctx context.Context, key string, attempt *entity.SignIn) error {
	data, err := json.Marshal(attempt)
	if err != nil {
		return fmt.Errorf("cache - SaveSignIn: %w", err)
	}

	ttl := time.Until(attempt.ExpiresAt)
	if ttl <= 0 {
		return entity.ErrInvalidCredentials
	}

	return s.db.Set(ctx, s.namespace+_signIn+key, data, ttl).Err()
}

// TakeSignIn consumes the attempt atomically across all application instances.
func (s *Store) TakeSignIn(ctx context.Context, key string) (*entity.SignIn, error) {
	data, err := s.db.GetDel(ctx, s.namespace+_signIn+key).Bytes()
	if errors.Is(err, redis.Nil) {
		return nil, entity.ErrInvalidCredentials
	}

	if err != nil {
		return nil, fmt.Errorf("cache - TakeSignIn: %w", err)
	}

	var attempt entity.SignIn
	if err := json.Unmarshal(data, &attempt); err != nil {
		return nil, fmt.Errorf("cache - TakeSignIn - decode: %w", err)
	}

	return &attempt, nil
}
