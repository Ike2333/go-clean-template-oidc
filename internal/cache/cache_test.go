package cache

import (
	"context"
	"testing"
	"time"

	"github.com/redis/go-redis/v9"
)

type redisFixture struct {
	redis.Cmdable
	values map[string]string
}

func (f *redisFixture) Get(_ context.Context, key string) *redis.StringCmd {
	if value, ok := f.values[key]; ok {
		return redis.NewStringResult(value, nil)
	}

	return redis.NewStringResult("", redis.Nil)
}

func (f *redisFixture) Set(_ context.Context, key string, value any, _ time.Duration) *redis.StatusCmd {
	data, ok := value.([]byte)
	if !ok {
		return redis.NewStatusResult("", redis.Nil)
	}

	f.values[key] = string(data)

	return redis.NewStatusResult("OK", nil)
}

func TestLoad(t *testing.T) {
	t.Parallel()

	const key = "test:cache:access"

	fake := &redisFixture{values: map[string]string{key: "initial"}}
	store := &Store{namespace: "test:", db: fake, ttl: time.Minute}
	calls := 0
	read := func() int {
		value, err := load(t.Context(), store, _access, "item", func() (int, error) {
			calls++

			return calls, nil
		})
		if err != nil {
			t.Fatalf("load(item) failed: %v", err)
		}

		return value
	}

	for _, tc := range []struct {
		version string
		want    int
	}{
		{version: "initial", want: 1},
		{version: "initial", want: 1},
		{version: _pending, want: 2},
		{version: _pending, want: 3},
		{version: "committed", want: 4},
		{version: "committed", want: 4},
	} {
		fake.values[key] = tc.version
		if got := read(); got != tc.want {
			t.Errorf("load(%s) = %d, want %d", tc.version, got, tc.want)
		}
	}
}
