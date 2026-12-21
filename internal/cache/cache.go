// Package cache decorates repository contracts with Redis read-through caching.
package cache

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

const (
	_access  = "access"
	_logs    = "logs"
	_pending = "writing:"
)

type Store struct {
	namespace string
	bloom     *usernameBloom
	db        redis.Cmdable
	ttl       time.Duration
	log       logger.Interface
}

func New(client *redis.Client, appName string, ttl time.Duration, log logger.Interface) *Store {
	return &Store{namespace: appName + ":", db: client, ttl: ttl, log: log}
}

func (s *Store) scopeKey(scope string) string {
	return s.namespace + "cache:" + scope
}

// A unique generation keeps late fills from resurrecting invalidated values.
func (s *Store) generation(ctx context.Context, scope string) (string, error) {
	key := s.scopeKey(scope)

	version, err := s.db.Get(ctx, key).Result()
	if !errors.Is(err, redis.Nil) {
		return version, err
	}

	version = uuid.NewString()

	won, err := s.db.SetNX(ctx, key, version, s.ttl+s.ttl).Result()
	if err != nil || won {
		return version, err
	}

	return s.db.Get(ctx, key).Result()
}

func load[T any](ctx context.Context, s *Store, scope, key string, fetch func() (T, error)) (T, error) {
	version, err := s.generation(ctx, scope)
	if err != nil || strings.HasPrefix(version, _pending) {
		return fetch()
	}

	full := s.scopeKey(scope) + ":" + version + ":" + key

	data, err := s.db.Get(ctx, full).Bytes()
	if err == nil {
		var result T
		if json.Unmarshal(data, &result) == nil && string(data) != "null" {
			return result, nil
		}
	}

	result, err := fetch()
	if err != nil {
		return result, err
	}

	encoded, err := json.Marshal(result)
	if err == nil {
		err = s.db.Set(ctx, full, encoded, s.ttl).Err()
	}

	if err != nil {
		s.log.Warn("Cache fill failed for %s: %v", scope, err)
	}

	return result, nil
}

func queryKey(input any) string {
	data, err := json.Marshal(input)
	if err != nil {
		return uuid.NewString()
	}

	return fmt.Sprintf("%x", sha256.Sum256(data))
}

func (s *Store) invalidate(ctx context.Context, scope string, err error) error {
	if err != nil {
		return err
	}

	const drop = "local value=redis.call('GET',KEYS[1]) if value and string.sub(value,1,string.len(ARGV[1]))~=ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0"
	if e := s.db.Eval(context.WithoutCancel(ctx), drop, []string{s.scopeKey(scope)}, _pending).Err(); e != nil {
		s.log.Warn("Cache invalidation failed for %s: %v", scope, e)
	}

	return nil
}

type page[T any] struct {
	Rows  []T
	Total int
}
