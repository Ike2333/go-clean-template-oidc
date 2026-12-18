package cache

import (
	"context"
	"fmt"
	"math"
	"math/bits"
	"os"
	"strings"
	"sync/atomic"

	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/spaolacci/murmur3"
)

// All mutable filter data lives in Redis. A failed writer stops trusting
// negatives until the next successful rebuild.
type usernameBloom struct {
	prefix              string
	capacity, size      int64
	hashes, generations int
	unsafe              atomic.Bool
}

func (s *Store) ConfigureBloom(capacity int64, probability float64, generations int) error {
	const maxBits = 1 << 32 // Redis string limit is 512 MiB.

	if capacity <= 0 || !(probability > 0 && probability < 1) || generations < 1 {
		return fmt.Errorf("invalid username Bloom parameters: %w", os.ErrInvalid)
	}

	size := math.Ceil(-float64(capacity) * math.Log(probability) / (math.Ln2 * math.Ln2))
	if size > maxBits {
		return fmt.Errorf("username Bloom bitmap exceeds Redis limit: %w", os.ErrInvalid)
	}

	hashes := max(1, int(math.Round(size/float64(capacity)*math.Ln2)))
	s.bloom = &usernameBloom{prefix: fmt.Sprintf("bms:username-bloom:%.0f:%d", size, hashes), capacity: capacity, size: int64(size), hashes: hashes, generations: generations}

	return nil
}

// Guava writes each Murmur3 word little-endian. BMS reads these bytes
// through a big-endian ByteBuffer and applies Java long overflow and floorMod.
func (b *usernameBloom) offsets(name string) []any {
	const fallback = 0x9E3779B97F4A7C15

	first, second := murmur3.Sum128([]byte(strings.TrimSpace(name)))

	first, second = bits.ReverseBytes64(first), bits.ReverseBytes64(second)
	if second == 0 {
		second = fallback
	}

	offsets := make([]any, b.hashes)
	for i := range offsets {
		value := int64(first) % b.size //nolint:gosec // Reinterpret the signed Java long bit pattern.
		offsets[i] = (value + b.size) % b.size
		first += second
	}

	return offsets
}

// Reading the active generation, checking readiness and testing every bitmap
// in one script also handles concurrent rollovers by other service instances.
const _checkName = `
local p = KEYS[1]
if redis.call('GET',p..':ready') ~= '1' then return 1 end
local last = tonumber(redis.call('GET',p..':active'))
if not last or last < 0 or last >= tonumber(ARGV[1]) then return 1 end
for gen=0,last do
 local key = p..':gen:'..gen
 if redis.call('EXISTS',key)==0 or tonumber(redis.call('GET',p..':count:'..gen) or '0')<=0 then return 1 end
 local match = true
 for i=2,#ARGV do
  if redis.call('GETBIT',key,ARGV[i])==0 then match=false break end
 end
 if match and #ARGV>1 then return 1 end
end
return 0`

const _addName = `
local p = KEYS[1]
local gen = tonumber(redis.call('GET',p..':active'))
local count = tonumber(redis.call('GET',p..':count:'..(gen or 0)))
if not gen or not count or redis.call('EXISTS',p..':gen:'..gen)==0 then
 redis.call('DEL',p..':ready')
end
gen = gen or 0
if (count or 0)>=tonumber(ARGV[1]) and gen+1<tonumber(ARGV[2]) then gen=gen+1 end
redis.call('SET',p..':active',gen)
local changed=false
for i=3,#ARGV do
 if redis.call('SETBIT',p..':gen:'..gen,ARGV[i],1)==0 then changed=true end
end
if changed then redis.call('INCR',p..':count:'..gen) end
return gen`

func (s *Store) WarmUsernames(ctx context.Context, source repo.UserRepo) error {
	b := s.bloom

	incomplete, err := s.db.Eval(ctx, _checkName, []string{b.prefix}, b.generations).Int()
	if err != nil {
		return fmt.Errorf("cache - check username filter: %w", err)
	}

	if incomplete == 0 && !b.unsafe.Load() {
		return nil
	}

	ready := b.prefix + ":ready"
	if err := s.db.Del(ctx, ready).Err(); err != nil {
		return err
	}

	if err := source.WalkUsernames(ctx, func(name string) error { return s.addName(ctx, name) }); err != nil {
		return fmt.Errorf("cache - warm usernames: %w", err)
	}

	if err := s.db.Set(ctx, ready, "1", 0).Err(); err != nil {
		return err
	}

	b.unsafe.Store(false)

	return nil
}

func (s *Store) addName(ctx context.Context, name string) error {
	b := s.bloom
	args := append([]any{b.capacity, b.generations}, b.offsets(name)...)

	return s.db.Eval(ctx, _addName, []string{b.prefix}, args...).Err()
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
		args := append([]any{b.generations}, b.offsets(name)...)

		maybe, err := s.db.Eval(ctx, _checkName, []string{b.prefix}, args...).Int()
		if err == nil && maybe == 0 {
			return false, nil
		}
	}

	return lookup(ctx, name)
}
