package entity

import "time"

const (
	FrequencyInterval = 15 * time.Minute
	FrequencyCount    = 24
	RetainedHours     = 48
	DayHours          = 24
)

type Sample struct {
	Endpoint string
	Elapsed  time.Duration
	At       time.Time
	Visit    bool
	Failed   bool
}

type Frequency struct {
	Start    time.Time       `json:"bucketStart"`
	Requests int64           `json:"requests"`
	Failures *FailureSummary `json:"failures,omitempty"`
}

type FailureSummary struct {
	EstimatedRoutes int64            `json:"estimatedRoutes"`
	Hotspots        []FailureHotspot `json:"hotspots"`
}

type FailureHotspot struct {
	Endpoint          string `json:"endpoint"`
	EstimatedRequests int64  `json:"estimatedRequests"`
}

type Hotspot struct {
	Method   string   `json:"method"`
	Path     string   `json:"path"`
	Requests int64    `json:"requests"`
	P50      *float64 `json:"p50Ms"`
	P95      *float64 `json:"p95Ms"`
	P99      *float64 `json:"p99Ms"`
}

type Visit struct {
	Start  time.Time `json:"bucketStart"`
	Visits int64     `json:"visits"`
	Total  int64     `json:"totalVisitors"`
}

type Window struct {
	Total int64
	Hours []Visit
}

type History struct {
	Points []Visit   `json:"visitorHistory"`
	From   time.Time `json:"from"`
	To     time.Time `json:"to"`
}

type Runtime struct {
	ProcessCPU float64   `json:"processCpuUsage"`
	SystemCPU  float64   `json:"systemCpuUsage"`
	Load       float64   `json:"systemLoadAverage"`
	Heap       uint64    `json:"heapUsedBytes"`
	Goal       uint64    `json:"heapGoalBytes"`
	Stack      uint64    `json:"stackBytes"`
	Goroutines int       `json:"goroutines"`
	GC         uint32    `json:"gcCycles"`
	Uptime     int64     `json:"uptimeSeconds"`
	CPUs       int       `json:"availableProcessors"`
	Captured   time.Time `json:"capturedAt"`
}

type RedisRuntime struct {
	Version string    `json:"version"`
	Started time.Time `json:"startedAt"`
	Uptime  int64     `json:"uptimeSeconds"`
	Used    int64     `json:"usedMemoryBytes"`
	Peak    int64     `json:"peakMemoryBytes"`
	Max     int64     `json:"maxMemoryBytes"`
	Clients int64     `json:"connectedClients"`
	Ops     int64     `json:"opsPerSecond"`
}

type Overview struct {
	Visitors struct {
		Total  int64 `json:"totalVisitors"`
		Recent int64 `json:"last24HoursVisitors"`
	} `json:"visitors"`
	Requests struct {
		Total   int64 `json:"totalRequests"`
		Today   int64 `json:"todayRequests"`
		Tracked int   `json:"trackedApis"`
	} `json:"requests"`
	Runtime  *Runtime      `json:"runtime"`
	Redis    *RedisRuntime `json:"redis"`
	Captured time.Time     `json:"capturedAt"`
}
