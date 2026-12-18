package cache

import (
	"context"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/redis/go-redis/v9"
)

const (
	_monitor   = "bms:monitor:"
	_total     = _monitor + "requests:total"
	_visits    = _monitor + "visits:total"
	_dailyTTL  = 7 * 24 * time.Hour
	_top       = 10
	_median    = 0.5
	_p95       = 0.95
	_p99       = 0.99
	_quantiles = 3
	_pair      = 2
)

type monitor struct {
	repo.VisitorRepo
	db redis.Cmdable
}

func (s *Store) Monitor(next repo.VisitorRepo) repo.MonitorRepo {
	return &monitor{VisitorRepo: next, db: s.db}
}

func bucket(t time.Time) string {
	return _monitor + "api:15m:" + strconv.FormatInt(t.Unix(), 10) + ":"
}
func daily(t time.Time) string { return _monitor + "requests:daily:" + t.UTC().Format("20060102") }
func hour(t time.Time) string  { return _monitor + "visits:hour:" + strconv.FormatInt(t.Unix(), 10) }

// Keep the ranking and count even when Redis has no t-digest support.
const _record = `
redis.call('INCR',KEYS[1])
redis.call('ZINCRBY',KEYS[2],1,ARGV[1])
redis.call('INCR',KEYS[3])
redis.call('INCR',KEYS[4])
redis.call('EXPIREAT',KEYS[1],ARGV[2])
redis.call('EXPIREAT',KEYS[2],ARGV[2])
redis.call('EXPIREAT',KEYS[4],ARGV[3])
if ARGV[5]=='1' then
 local total=redis.call('INCR',KEYS[6])
 redis.call('INCR',KEYS[7])
 redis.call('SET',KEYS[8],total)
 redis.call('EXPIREAT',KEYS[7],ARGV[6])
 redis.call('EXPIREAT',KEYS[8],ARGV[6])
end
if redis.call('EXISTS',KEYS[5])==0 then
 local created=redis.pcall('TDIGEST.CREATE',KEYS[5])
 if created.err then return 0 end
 redis.call('EXPIREAT',KEYS[5],ARGV[2])
end
redis.pcall('TDIGEST.ADD',KEYS[5],ARGV[4])
return 1`

func (m *monitor) Record(ctx context.Context, event entity.Sample) error {
	now := event.At.UTC()
	start := now.Truncate(entity.FrequencyInterval)
	prefix := bucket(start)
	h := now.Truncate(time.Hour)
	keys := []string{prefix + "volume", prefix + "ranking", _total, daily(now), prefix + "latency:" + event.Endpoint, _visits, hour(h), hour(h) + ":total"}
	expiry := start.Add(entity.FrequencyInterval * entity.FrequencyCount)
	dayEnd := now.Truncate(entity.DayHours * time.Hour).Add(_dailyTTL)
	ms := float64(event.Elapsed) / float64(time.Millisecond)

	return m.db.Eval(ctx, _record, keys, event.Endpoint, expiry.Unix(), dayEnd.Unix(), ms, event.Visit, h.Add(entity.RetainedHours*time.Hour).Unix()).Err()
}

func number(value any) int64 {
	text, ok := value.(string)
	if !ok {
		return 0
	}

	n, err := strconv.ParseInt(text, 10, 64)
	if err != nil {
		return 0
	}

	return n
}

func (m *monitor) Window(ctx context.Context, to time.Time) (*entity.Window, error) {
	from := to.Add(-entity.RetainedHours * time.Hour)

	keys := []string{_visits}
	for t := from; t.Before(to); t = t.Add(time.Hour) {
		keys = append(keys, hour(t), hour(t)+":total")
	}

	counts, err := m.db.MGet(ctx, keys...).Result()
	if err != nil {
		return nil, fmt.Errorf("monitor - Window: %w", err)
	}

	w := &entity.Window{Total: number(counts[0]), Hours: make([]entity.Visit, entity.RetainedHours)}
	for i := range w.Hours {
		w.Hours[i] = entity.Visit{Start: from.Add(time.Duration(i) * time.Hour), Visits: number(counts[i*_pair+1]), Total: number(counts[(i+1)*_pair])}
	}

	return w, nil
}

func (m *monitor) Counters(ctx context.Context, now time.Time) (*entity.Overview, error) {
	data, err := m.db.MGet(ctx, _total, daily(now)).Result()
	if err != nil {
		return nil, err
	}

	overview := &entity.Overview{Captured: now}
	overview.Requests.Total, overview.Requests.Today = number(data[0]), number(data[1])

	info, err := m.db.Info(ctx, "server", "memory", "clients", "stats").Result()
	if err == nil {
		overview.Redis = redisInfo(info, now)
	}

	return overview, nil
}

func redisInfo(info string, now time.Time) *entity.RedisRuntime {
	values := make(map[string]string)

	for line := range strings.Lines(info) {
		key, value, found := strings.Cut(strings.TrimSpace(line), ":")
		if found {
			values[key] = value
		}
	}

	uptime := number(values["uptime_in_seconds"])

	return &entity.RedisRuntime{Version: values["redis_version"], Uptime: uptime, Started: now.Add(-time.Duration(uptime) * time.Second), Used: number(values["used_memory"]), Peak: number(values["used_memory_peak"]), Max: number(values["maxmemory"]), Clients: number(values["connected_clients"]), Ops: number(values["instantaneous_ops_per_sec"])}
}

func (m *monitor) Frequency(ctx context.Context, now time.Time) ([]entity.Frequency, error) {
	first := now.Truncate(entity.FrequencyInterval).Add(-(entity.FrequencyCount - 1) * entity.FrequencyInterval)
	result := make([]entity.Frequency, entity.FrequencyCount)

	keys := make([]string, len(result))
	for i := range result {
		result[i].Start = first.Add(time.Duration(i) * entity.FrequencyInterval)
		keys[i] = bucket(result[i].Start) + "volume"
	}

	counts, err := m.db.MGet(ctx, keys...).Result()
	if err != nil {
		return nil, err
	}

	for i, count := range counts {
		result[i].Requests = number(count)
	}

	return result, nil
}

func (m *monitor) Hotspots(ctx context.Context, start time.Time) ([]entity.Hotspot, error) {
	prefix := bucket(start)

	ranked, err := m.db.ZRevRangeWithScores(ctx, prefix+"ranking", 0, _top-1).Result()
	if err != nil {
		return nil, err
	}

	rows := make([]entity.Hotspot, len(ranked))
	requests := make([]*redis.FloatSliceCmd, len(ranked))
	pipe := m.db.Pipeline()

	for i, item := range ranked {
		endpoint, ok := item.Member.(string)
		if !ok {
			return nil, entity.ErrInvalidInput
		}

		method, path, _ := strings.Cut(endpoint, " ")
		rows[i] = entity.Hotspot{Method: method, Path: path, Requests: int64(item.Score)}
		requests[i] = pipe.TDigestQuantile(ctx, prefix+"latency:"+endpoint, _median, _p95, _p99)
	}

	if _, err := pipe.Exec(ctx); err != nil && ctx.Err() != nil {
		return nil, ctx.Err()
	}

	for i, cmd := range requests {
		if values, err := cmd.Result(); err == nil && len(values) == _quantiles {
			rows[i].P50, rows[i].P95, rows[i].P99 = quantile(values[0]), quantile(values[1]), quantile(values[2])
		}
	}

	return rows, nil
}

func quantile(value float64) *float64 {
	if math.IsNaN(value) || math.IsInf(value, 0) {
		return nil
	}

	return &value
}
