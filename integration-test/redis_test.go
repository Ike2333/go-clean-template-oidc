package integration_test

import (
	"context"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/evrone/go-clean-template/internal/cache"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/redis/go-redis/v9"
	"github.com/stretchr/testify/require"
)

type usernameSource struct {
	repo.UserRepo
	names map[string]bool
	reads int
}

func (s *usernameSource) WalkUsernames(_ context.Context, visit func(string) error) error {
	for name := range s.names {
		if err := visit(name); err != nil {
			return err
		}
	}

	return nil
}

func (s *usernameSource) UsernameExists(_ context.Context, name string) (bool, error) {
	s.reads++

	return s.names[name], nil
}

func (s *usernameSource) Store(_ context.Context, user *entity.User) error {
	s.names[user.Username] = true

	return nil
}

func redisTestClient(t *testing.T) *redis.Client {
	t.Helper()

	const testDB = 15

	c := redis.NewClient(&redis.Options{Addr: "redis:6379", Password: os.Getenv("REDIS_PASSWORD"), DB: testDB})

	t.Cleanup(func() {
		if err := c.Close(); err != nil {
			t.Error(err)
		}
	})

	return c
}

func TestRedisUsernameBloom(t *testing.T) {
	const prefix = "integration:username-bloom:v2:1:0.001:2"

	ctx := t.Context()
	c := redisTestClient(t)

	store := cache.New(c, "integration", time.Minute, logger.New("error"))
	require.NoError(t, store.ConfigureBloom(1, 0.001, 2))

	keys := []string{prefix + ":ready", prefix + ":active", prefix + ":gen:0", prefix + ":gen:1"}
	require.NoError(t, c.Del(ctx, keys...).Err())

	src := &usernameSource{names: map[string]bool{"initial": true}}
	users := store.Users(src)
	check := func(name string, exists, read bool) {
		t.Helper()

		before := src.reads

		got, err := users.UsernameExists(ctx, name)
		if err != nil || got != exists || (src.reads > before) != read {
			t.Fatalf("lookup %s = %t, read=%t err=%v, want %t, %t", name, got, src.reads > before, err, exists, read)
		}
	}
	check("initial", true, true)

	require.NoError(t, store.WarmUsernames(ctx, src))

	check("unknown", false, false)
	check("   ", false, false)
	check(" initial ", true, true)
	require.True(t, c.BFExists(ctx, prefix+":gen:0", "initial").Val())

	for _, name := range []string{"new-account", "小明"} {
		require.NoError(t, users.Store(ctx, &entity.User{Username: name}))

		check(name, true, true)
	}

	if got := c.Get(ctx, prefix+":active").Val(); got != "1" {
		t.Fatalf("active generation = %s, want 1", got)
	}

	check("initial", true, true)
	delete(src.names, "initial")
	check("initial", false, true)

	require.NoError(t, c.Del(ctx, prefix+":gen:0").Err())

	check("unknown", false, true)
	require.NoError(t, store.WarmUsernames(ctx, src))
	check("new-account", true, true)
	check("小明", true, true)
	check("unknown", false, false)
	require.NoError(t, c.Del(ctx, prefix+":gen:1").Err())
	require.NoError(t, users.Store(ctx, &entity.User{Username: "after-loss"}))
	check("after-loss", true, true)
	check("unknown", false, true)
}

func TestRedisMonitor(t *testing.T) {
	ctx := t.Context()
	c := redisTestClient(t)
	m := cache.New(c, "integration", time.Minute, logger.New("error")).Monitor(nil)
	start := time.Now().UTC().Truncate(entity.FrequencyInterval)

	before, err := m.Window(ctx, start.Truncate(time.Hour).Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}

	for i := 1; i <= 12; i++ {
		sample := entity.Sample{At: start, Endpoint: "GET /v1/test", Elapsed: time.Duration(i) * time.Millisecond, Visit: true}
		require.NoError(t, m.Record(ctx, sample))
	}

	after, err := m.Window(ctx, start.Truncate(time.Hour).Add(time.Hour))
	require.NoError(t, err)
	require.Equal(t, before.Total+12, after.Total)

	other := cache.New(c, "other-app", time.Minute, logger.New("error")).Monitor(nil)
	isolated, err := other.Window(ctx, start.Truncate(time.Hour).Add(time.Hour))
	require.NoError(t, err)
	require.Zero(t, isolated.Total)
	require.Equal(t, after.Total, after.Hours[len(after.Hours)-1].Total)

	ranking, err := m.Hotspots(ctx, start)
	require.NoError(t, err)
	require.NotEmpty(t, ranking)
	first := ranking[0]
	require.GreaterOrEqual(t, first.Requests, int64(12))
	require.NotNil(t, first.P50)
	require.NotNil(t, first.P95)
	require.NotNil(t, first.P99)
	require.LessOrEqual(t, *first.P50, *first.P95)
	require.LessOrEqual(t, *first.P95, *first.P99)
}

func TestRedisFailureEstimates(t *testing.T) {
	ctx := t.Context()
	c := redisTestClient(t)
	m := cache.New(c, "integration", time.Minute, logger.New("error")).Monitor(nil)
	start := time.Now().UTC().Truncate(entity.FrequencyInterval).Add(-time.Hour)
	prefix := fmt.Sprintf("integration:monitor:api:15m:%d:", start.Unix())
	keys := []string{prefix + "errors:top", prefix + "errors:counts", prefix + "errors:routes"}
	require.NoError(t, c.Del(ctx, keys...).Err())
	require.NoError(t, c.Del(ctx, prefix+"volume", prefix+"ranking").Err())

	record := func(endpoint string, failed bool) {
		t.Helper()
		require.NoError(t, m.Record(ctx, entity.Sample{At: start, Endpoint: endpoint, Failed: failed, Elapsed: time.Millisecond}))
	}
	read := func() entity.Frequency {
		t.Helper()

		buckets, err := m.Frequency(ctx, start)
		require.NoError(t, err)
		require.Len(t, buckets, entity.FrequencyCount)
		require.Nil(t, buckets[len(buckets)-2].Failures)

		return buckets[len(buckets)-1]
	}

	record("POST /v1/auth/login", false)
	require.Nil(t, read().Failures)
	require.Zero(t, c.Exists(ctx, keys...).Val())
	record("POST /v1/auth/login", true)
	record("GET /v1/tasks/{id}", true)
	record("POST /v1/auth/login", true)

	bucket := read()
	require.Equal(t, int64(4), bucket.Requests)
	require.NotNil(t, bucket.Failures)
	require.Equal(t, int64(2), bucket.Failures.EstimatedRoutes)
	require.Equal(t, []entity.FailureHotspot{
		{Endpoint: "POST /v1/auth/login", EstimatedRequests: 2},
		{Endpoint: "GET /v1/tasks/{id}", EstimatedRequests: 1},
	}, bucket.Failures.Hotspots)

	for _, key := range keys {
		require.Equal(t, c.ExpireTime(ctx, prefix+"volume").Val(), c.ExpireTime(ctx, key).Val())
	}

	require.NoError(t, c.Del(ctx, keys[1]).Err())
	record("GET /v1/tasks/{id}", true)
	require.Nil(t, read().Failures)
	require.Equal(t, int64(5), read().Requests)

	ranking, err := m.Hotspots(ctx, start)
	require.NoError(t, err)
	require.Len(t, ranking, 2)
	require.Equal(t, int64(3), ranking[0].Requests)
}

func TestMediaQueueLease(t *testing.T) {
	c := redisTestClient(t)
	ctx := t.Context()
	q := cache.New(c, "integration", time.Minute, logger.New("error")).MediaQueue()
	obj := entity.MediaObject{Scene: entity.Avatar, TargetID: 17, Size: 123}
	obj.Key = obj.NewKey(obj.TargetID)
	deadline := time.Now().Add(time.Minute)
	require.NoError(t, q.Register(ctx, &obj, deadline))
	next := obj
	next.Key = next.NewKey(next.TargetID)
	require.NoError(t, q.Register(ctx, &next, deadline))
	_, err := q.Pending(ctx, &obj)
	require.ErrorIs(t, err, entity.ErrConflict)
	require.NoError(t, q.Confirmed(ctx, &obj))
	size, err := q.Pending(ctx, &next)
	require.NoError(t, err)
	require.Equal(t, next.Size, size)
	require.NoError(t, q.Confirmed(ctx, &next))
	require.NoError(t, q.Schedule(ctx, &next))
	member := "AVATAR:17:" + next.Key
	score, err := c.ZScore(ctx, "integration:media:cleanup", member).Result()
	require.NoError(t, err)
	require.Equal(t, float64(deadline.UnixMilli()), score)
	require.NoError(t, c.ZAdd(ctx, "integration:media:cleanup", redis.Z{Member: member, Score: 0}).Err())
	batch, err := q.Claim(ctx, 100)
	require.NoError(t, err)

	next.Size = 0
	require.Contains(t, batch, next)

	again, err := q.Claim(ctx, 100)
	require.NoError(t, err)
	require.NotContains(t, again, next)
	require.NoError(t, q.Acknowledge(ctx, append(batch, obj)))
}
