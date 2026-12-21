package cache

import (
	"context"
	"fmt"
	"os"
	"strings"
	"sync/atomic"

	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/google/uuid"
)

type usernameBloom struct {
	prefix      string
	capacity    int64
	probability float64
	generations int
	unsafe      atomic.Bool
}

func (s *Store) ConfigureBloom(capacity int64, probability float64, generations int) error {
	if capacity <= 0 || !(probability > 0 && probability < 1) || generations < 1 {
		return fmt.Errorf("invalid username Bloom parameters: %w", os.ErrInvalid)
	}

	// Native Redis filters cannot read the old bitmap representation.
	s.bloom = &usernameBloom{
		prefix:   fmt.Sprintf("%susername-bloom:v2:%d:%g:%d", s.namespace, capacity, probability, generations),
		capacity: capacity, probability: probability, generations: generations,
	}

	return nil
}

// A missing or empty generation must never be interpreted as a definite miss.
// With no name this script only checks whether startup can skip the SQL scan.
const _checkName = `
local p = KEYS[1]
if redis.call('GET',p..':ready') ~= '1' then return 1 end
local last = tonumber(redis.call('GET',p..':active'))
if not last or last < 0 or last >= tonumber(ARGV[1]) then return 1 end
for gen=0,last do
 local key = p..':gen:'..gen
 if redis.call('BF.CARD',key)==0 then return 1 end
 if ARGV[2] and redis.call('BF.EXISTS',key,ARGV[2])==1 then return 1 end
end
return 0`

// Redis owns the filter, including hashing, sizing and membership tests.
// Switch generations atomically with the insert. The final key can expand
// internally so reaching the configured generation limit never drops names.
const _writeName = `
local p, capacity, limit = KEYS[1], tonumber(ARGV[1]), tonumber(ARGV[2])
local function reserve(gen)
 local key = p..':gen:'..gen
 redis.call('UNLINK',key)
 if gen+1 == limit then
  redis.call('BF.RESERVE',key,ARGV[3],capacity,'EXPANSION',1)
 else
  redis.call('BF.RESERVE',key,ARGV[3],capacity,'NONSCALING')
 end
 redis.call('SET',p..':active',gen)
 return key
end
if ARGV[5] then
 redis.call('SET',p..':ready',ARGV[5])
 reserve(0)
 return 0
end
local gen = tonumber(redis.call('GET',p..':active'))
if not gen or gen < 0 or gen >= limit then return redis.error_reply('invalid active generation') end
local key = p..':gen:'..gen
if redis.call('EXISTS',key)==0 then return redis.error_reply('missing active filter') end
if gen+1 < limit and redis.call('BF.CARD',key)>=capacity then
 key = reserve(gen+1)
end
return redis.call('BF.ADD',key,ARGV[4])`

// A concurrent rebuild or a failed writer invalidates the old scan's token.
const _finishWarm = `
if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end
redis.call('SET',KEYS[1],'1')
return 1`

func (s *Store) WarmUsernames(ctx context.Context, source repo.UserRepo) error {
	b := s.bloom

	incomplete, err := s.db.Eval(ctx, _checkName, []string{b.prefix}, b.generations).Int()
	if err != nil {
		return fmt.Errorf("cache - check username filter: %w", err)
	}

	if incomplete == 0 && !b.unsafe.Load() {
		return nil
	}

	token := uuid.NewString()
	if err := s.db.Eval(ctx, _writeName, []string{b.prefix}, b.capacity, b.generations, b.probability, "", token).Err(); err != nil {
		return fmt.Errorf("cache - initialize username filter: %w", err)
	}

	if err := source.WalkUsernames(ctx, func(name string) error { return s.addName(ctx, name) }); err != nil {
		return fmt.Errorf("cache - warm usernames: %w", err)
	}

	published, err := s.db.Eval(ctx, _finishWarm, []string{b.prefix + ":ready"}, token).Int()
	if err != nil {
		return fmt.Errorf("cache - publish username filter: %w", err)
	}

	if published == 1 {
		b.unsafe.Store(false)
	}

	return nil
}

func (s *Store) addName(ctx context.Context, name string) error {
	b := s.bloom

	name = strings.TrimSpace(name)
	if name == "" {
		return nil
	}

	return s.db.Eval(ctx, _writeName, []string{b.prefix}, b.capacity, b.generations, b.probability, name).Err()
}

func (s *Store) remember(ctx context.Context, name string) {
	ctx = context.WithoutCancel(ctx)
	if err := s.addName(ctx, name); err != nil {
		s.bloom.unsafe.Store(true)
		s.log.Warn("Username filter write failed, using PostgreSQL: %v", err)

		if err := s.db.Del(ctx, s.bloom.prefix+":ready").Err(); err != nil {
			s.log.Warn("Username filter invalidation failed: %v", err)
		}
	}
}

func (s *Store) usernameExists(ctx context.Context, name string, lookup func(context.Context, string) (bool, error)) (bool, error) {
	b := s.bloom

	name = strings.TrimSpace(name)
	if name == "" {
		return false, nil
	}

	if !b.unsafe.Load() {
		maybe, err := s.db.Eval(ctx, _checkName, []string{b.prefix}, b.generations, name).Int()
		if err == nil && maybe == 0 {
			return false, nil
		}
	}

	return lookup(ctx, name)
}
