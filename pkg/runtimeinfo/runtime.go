// Package runtimeinfo samples process and host CPU counters.
package runtimeinfo

import (
	"runtime"
	"sync"
	"time"
)

type sample struct {
	process, total, busy, load float64
	at                         time.Time
}

type Sampler struct {
	mu   sync.Mutex
	last sample
}

func New() *Sampler { return &Sampler{last: read()} }

func (s *Sampler) CPU() (process, system, load float64) {
	s.mu.Lock()
	defer s.mu.Unlock()

	current := read()
	previous := s.last
	s.last = current

	elapsed := current.at.Sub(previous.at).Seconds()
	if elapsed > 0 {
		process = (current.process - previous.process) / elapsed / float64(runtime.GOMAXPROCS(0))
	}

	if current.total > previous.total {
		system = (current.busy - previous.busy) / (current.total - previous.total)
	}

	return max(0, min(process, 1)), max(0, min(system, 1)), current.load
}
