package cache

import (
	"context"
	"encoding/json"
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
	_dailyTTL  = 7 * 24 * time.Hour
	_top       = 10
	_quantiles = 3
	_pair      = 2
)

type monitor struct {
	repo.VisitorRepo
	prefix string
	db     redis.Cmdable
	record *redis.Script
}

func (s *Store) Monitor(next repo.VisitorRepo) repo.MonitorRepo {
	return &monitor{VisitorRepo: next, db: s.db, prefix: s.namespace + "monitor:", record: redis.NewScript(_record)}
}

func (m *monitor) bucket(t time.Time) string {
	return m.prefix + "api:15m:" + strconv.FormatInt(t.Unix(), 10) + ":"
}

func (m *monitor) daily(t time.Time) string {
	return m.prefix + "requests:daily:" + t.UTC().Format("20060102")
}

func (m *monitor) closing(t time.Time) string {
	return m.prefix + "visits:closing-total:" + strconv.FormatInt(t.Unix(), 10)
}

func (m *monitor) hour(t time.Time) string {
	return m.prefix + "visits:hour:" + strconv.FormatInt(t.Unix(), 10)
}

func appendFailureKeys(keys []string, prefix string) []string {
	return append(keys, prefix+"errors:top", prefix+"errors:counts", prefix+"errors:routes")
}

// Exact request and visit counters are independent of the optional sketches.
// Only failed calls allocate the three extra keys, with the same bucket expiry.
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
if KEYS[9] then
 local top, counts, routes = KEYS[9], KEYS[10], KEYS[11]
 local present = redis.call('EXISTS',top,counts,routes)
 if present==0 then
  redis.pcall('TOPK.RESERVE',top,3,256,5,0.9)
  redis.pcall('CMS.INITBYPROB',counts,0.001,0.01)
 end
 -- Never mix a newly allocated sketch with partial data from an older one.
 if present==0 or present==3 then
  redis.pcall('TOPK.ADD',top,ARGV[1])
  redis.pcall('CMS.INCRBY',counts,ARGV[1],1)
  redis.pcall('PFADD',routes,ARGV[1])
  redis.call('EXPIREAT',top,ARGV[2])
  redis.call('EXPIREAT',counts,ARGV[2])
  redis.call('EXPIREAT',routes,ARGV[2])
 end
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
	prefix := m.bucket(start)
	h := now.Truncate(time.Hour)

	keys := []string{prefix + "volume", prefix + "ranking", m.prefix + "requests:total", m.daily(now), prefix + "latency:" + event.Endpoint, m.prefix + "visits:total", m.hour(h), m.closing(h)}
	if event.Failed {
		keys = appendFailureKeys(keys, prefix)
	}

	expiry := start.Add(entity.FrequencyInterval * entity.FrequencyCount)
	dayEnd := now.Truncate(entity.DayHours * time.Hour).Add(_dailyTTL)
	ms := float64(event.Elapsed) / float64(time.Millisecond)

	return m.record.Run(ctx, m.db, keys, event.Endpoint, expiry.Unix(), dayEnd.Unix(), ms, event.Visit, h.Add(entity.RetainedHours*time.Hour).Unix()).Err()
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

	keys := []string{m.prefix + "visits:total"}
	for t := from; t.Before(to); t = t.Add(time.Hour) {
		keys = append(keys, m.hour(t), m.closing(t))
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
	data, err := m.db.MGet(ctx, m.prefix+"requests:total", m.daily(now)).Result()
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

// Return exact volumes even if a sketch is missing or unsupported. Top-K
// selects candidates and Count-Min Sketch estimates their failure counts.
const _readFrequency = `
local function failures(topKey,countsKey,routesKey)
 if redis.call('EXISTS',topKey,countsKey,routesKey)~=3 then return false end
 local top = redis.pcall('TOPK.LIST',topKey)
 if top.err or #top==0 then return false end
 local counts = redis.pcall('CMS.QUERY',countsKey,unpack(top))
 local routes = redis.pcall('PFCOUNT',routesKey)
 if counts.err or type(routes)~='number' then return false end
 local rows = {}
 for i,endpoint in ipairs(top) do
  rows[i] = {endpoint=endpoint,estimatedRequests=counts[i]}
 end
 return cjson.encode({estimatedRoutes=routes,hotspots=rows})
end
local result = {}
for i=1,#KEYS,4 do
 result[#result+1] = {redis.call('GET',KEYS[i]) or '0',failures(KEYS[i+1],KEYS[i+2],KEYS[i+3])}
end
return result`

func (m *monitor) Frequency(ctx context.Context, now time.Time) ([]entity.Frequency, error) {
	first := now.Truncate(entity.FrequencyInterval).Add(-(entity.FrequencyCount - 1) * entity.FrequencyInterval)
	result := make([]entity.Frequency, entity.FrequencyCount)

	const keysPerBucket = 4

	keys := make([]string, 0, len(result)*keysPerBucket)
	for i := range result {
		result[i].Start = first.Add(time.Duration(i) * entity.FrequencyInterval)
		prefix := m.bucket(result[i].Start)
		keys = appendFailureKeys(append(keys, prefix+"volume"), prefix)
	}

	buckets, err := m.db.Eval(ctx, _readFrequency, keys).Slice()
	if err != nil {
		return nil, fmt.Errorf("monitor - Frequency: %w", err)
	}

	for i, raw := range buckets {
		row, ok := raw.([]any)
		if !ok || len(row) != _pair {
			return nil, entity.ErrInvalidInput
		}

		result[i].Requests = number(row[0])
		if data, ok := row[1].(string); ok {
			var summary entity.FailureSummary
			if err := json.Unmarshal([]byte(data), &summary); err == nil {
				result[i].Failures = &summary
			}
		}
	}

	return result, nil
}

func (m *monitor) Hotspots(ctx context.Context, start time.Time) ([]entity.Hotspot, error) {
	prefix := m.bucket(start)

	ranked, err := m.db.ZRevRangeWithScores(ctx, prefix+"ranking", 0, _top-1).Result()
	if err != nil {
		return nil, err
	}

	rows := make([]entity.Hotspot, len(ranked))
	if len(rows) == 0 {
		return rows, nil
	}

	keys := make([]string, len(rows))

	for i, item := range ranked {
		endpoint, ok := item.Member.(string)
		if !ok {
			return nil, entity.ErrInvalidInput
		}

		method, path, _ := strings.Cut(endpoint, " ")
		rows[i] = entity.Hotspot{Method: method, Path: path, Requests: int64(item.Score)}
		keys[i] = prefix + "latency:" + endpoint
	}

	values, err := m.db.Eval(ctx, _readQuantiles, keys).Slice()
	if err != nil {
		return nil, fmt.Errorf("monitor - read latency: %w", err)
	}

	for i, raw := range values {
		if v, ok := raw.([]any); ok && len(v) == _quantiles {
			rows[i].P50, rows[i].P95, rows[i].P99 = latency(v[0]), latency(v[1]), latency(v[2])
		}
	}

	return rows, nil
}

// Read all t-digests in one Redis operation. Missing digests have no
// percentiles but the sorted-set rank and exact count remain available.
const _readQuantiles = `
local result={}
for i,key in ipairs(KEYS) do
 local values=redis.pcall('TDIGEST.QUANTILE',key,0.5,0.95,0.99)
 result[i]=values.err and {} or values
end
return result`

func latency(raw any) *float64 {
	value, err := strconv.ParseFloat(fmt.Sprint(raw), 64)
	if err != nil || value < 0 {
		return nil
	}

	return quantile(value)
}

func quantile(value float64) *float64 {
	if math.IsNaN(value) || math.IsInf(value, 0) {
		return nil
	}

	return &value
}
