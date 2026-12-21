package cache

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/redis/go-redis/v9"
)

const (
	_register = `
redis.call('SET',KEYS[1],ARGV[1],'PXAT',ARGV[3])
redis.call('SET',KEYS[2],'1','PXAT',ARGV[3])
redis.call('ZADD',KEYS[3],ARGV[3],ARGV[2])
return 1`
	_confirmed = `
local deadline=redis.call('PEXPIRETIME',KEYS[2])
redis.call('DEL',KEYS[2])
if deadline>0 and redis.call('GET',KEYS[1])==ARGV[1] then
 redis.call('SET',KEYS[4],'1','PXAT',deadline)
 redis.call('ZREM',KEYS[3],ARGV[2])
 redis.call('DEL',KEYS[1])
 return 1
end
return 0`
	_schedule = `
local deadline=redis.call('PEXPIRETIME',KEYS[2])
return redis.call('ZADD',KEYS[1],'NX',math.max(0,deadline),ARGV[1])`
	_claim = `
local t=redis.call('TIME')
local now=t[1]*1000+math.floor(t[2]/1000)
local batch=redis.call('ZRANGEBYSCORE',KEYS[1],'-inf',now,'LIMIT',0,ARGV[1])
for _,item in ipairs(batch) do redis.call('ZADD',KEYS[1],now+60000,item) end
return batch`
)

type pending struct {
	db     redis.Cmdable
	prefix string
}

func (s *Store) MediaQueue() repo.MediaQueue {
	return &pending{db: s.db, prefix: s.namespace + "media:"}
}

func target(obj *entity.MediaObject) string {
	return string(obj.Scene) + ":" + strconv.FormatInt(obj.TargetID, 10)
}

func member(obj *entity.MediaObject) string {
	kind := "AVATAR"
	if obj.Scene == entity.Logo {
		kind = "ORGANIZATION_LOGO"
	}

	return kind + ":" + strconv.FormatInt(obj.TargetID, 10) + ":" + obj.Key
}

func candidate(value string) (entity.MediaObject, error) {
	kind, rest, _ := strings.Cut(value, ":")
	raw, key, _ := strings.Cut(rest, ":")

	id, err := strconv.ParseInt(raw, 10, 64)
	if err != nil {
		return entity.MediaObject{}, entity.ErrInvalidInput
	}

	obj := entity.MediaObject{TargetID: id, Key: key}

	switch kind {
	case "AVATAR":
		obj.Scene = entity.Avatar
	case "ORGANIZATION_LOGO":
		obj.Scene = entity.Logo
	default:
		return entity.MediaObject{}, entity.ErrInvalidInput
	}

	if !obj.ValidKey(0) || member(&obj) != value {
		return entity.MediaObject{}, entity.ErrInvalidInput
	}

	return obj, nil
}

func (q *pending) keys(obj *entity.MediaObject) []string {
	return []string{q.prefix + "pending:" + target(obj), q.prefix + "upload:" + member(obj), q.prefix + "cleanup", q.prefix + "hold:" + target(obj)}
}

func metadata(obj *entity.MediaObject) string {
	return obj.Key + "\n" + strconv.FormatInt(obj.Size, 10)
}

func (q *pending) Register(ctx context.Context, obj *entity.MediaObject, deadline time.Time) error {
	return q.db.Eval(ctx, _register, q.keys(obj), metadata(obj), member(obj), deadline.UnixMilli()).Err()
}

func (q *pending) Pending(ctx context.Context, obj *entity.MediaObject) (int64, error) {
	raw, err := q.db.Get(ctx, q.prefix+"pending:"+target(obj)).Result()
	if errors.Is(err, redis.Nil) {
		return 0, entity.ErrConflict
	}

	if err != nil {
		return 0, fmt.Errorf("media - pending: %w", err)
	}

	key, value, ok := strings.Cut(raw, "\n")
	if !ok || obj.Key != key {
		return 0, entity.ErrConflict
	}

	size, err := strconv.ParseInt(value, 10, 64)
	if err != nil || size <= 0 {
		return 0, entity.ErrConflict
	}

	return size, nil
}

func (q *pending) Confirmed(ctx context.Context, obj *entity.MediaObject) error {
	return q.db.Eval(ctx, _confirmed, q.keys(obj), metadata(obj), member(obj)).Err()
}

func (q *pending) Invalidate(ctx context.Context, obj *entity.MediaObject) error {
	return q.db.Del(ctx, q.prefix+"pending:"+target(obj)).Err()
}

func (q *pending) Schedule(ctx context.Context, obj *entity.MediaObject) error {
	return q.db.Eval(ctx, _schedule, []string{q.prefix + "cleanup", q.prefix + "hold:" + target(obj)}, member(obj)).Err()
}

func (q *pending) Claim(ctx context.Context, limit int) ([]entity.MediaObject, error) {
	values, err := q.db.Eval(ctx, _claim, []string{q.prefix + "cleanup"}, limit).StringSlice()
	if err != nil {
		return nil, fmt.Errorf("media - claim: %w", err)
	}

	batch := make([]entity.MediaObject, len(values))
	for i, value := range values {
		batch[i], err = candidate(value)
		if err != nil {
			return nil, err
		}
	}

	return batch, nil
}

func (q *pending) Acknowledge(ctx context.Context, items []entity.MediaObject) error {
	if len(items) == 0 {
		return nil
	}

	values := make([]any, len(items))
	for i := range items {
		values[i] = member(&items[i])
	}

	return q.db.ZRem(ctx, q.prefix+"cleanup", values...).Err()
}
