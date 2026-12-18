// Package monitor aggregates live request and authentication statistics.
package monitor

import (
	"context"
	"fmt"
	"runtime"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/pkg/runtimeinfo"
)

const (
	_points       = 12
	_maxHours     = 366 * entity.DayHours
	_defaultHours = 30 * entity.DayHours
)

type UseCase struct {
	repo    repo.MonitorRepo
	started time.Time
	sampler *runtimeinfo.Sampler
}

func New(r repo.MonitorRepo) usecase.Monitor {
	return newTraced(&UseCase{repo: r, started: time.Now(), sampler: runtimeinfo.New()})
}

func (uc *UseCase) Record(ctx context.Context, event entity.Sample) error {
	return uc.repo.Record(ctx, event)
}

func (uc *UseCase) Runtime(_ context.Context) (*entity.Runtime, error) {
	var stats runtime.MemStats
	runtime.ReadMemStats(&stats)

	process, system, load := uc.sampler.CPU()

	return &entity.Runtime{
		ProcessCPU: process, SystemCPU: system, Load: load, Heap: stats.HeapAlloc, Goal: stats.NextGC, Stack: stats.StackInuse,
		Goroutines: runtime.NumGoroutine(), GC: stats.NumGC, Uptime: int64(time.Since(uc.started) / time.Second),
		CPUs: runtime.GOMAXPROCS(0), Captured: time.Now().UTC(),
	}, nil
}

func (uc *UseCase) Overview(ctx context.Context, tracked int) (*entity.Overview, error) {
	now := time.Now().UTC()

	result, err := uc.repo.Counters(ctx, now)
	if err != nil {
		return nil, fmt.Errorf("MonitorUseCase - Overview - Counters: %w", err)
	}

	window, err := uc.repo.Window(ctx, now.Truncate(time.Hour).Add(time.Hour))
	if err != nil {
		return nil, err
	}

	result.Visitors.Total = window.Total
	for _, h := range window.Hours[max(0, len(window.Hours)-entity.DayHours):] {
		result.Visitors.Recent += h.Visits
	}

	result.Requests.Tracked = tracked
	result.Runtime, err = uc.Runtime(ctx)

	return result, err
}

func (uc *UseCase) Archive(ctx context.Context) error {
	current := time.Now().UTC().Truncate(time.Hour)

	window, err := uc.repo.Window(ctx, current.Add(time.Hour))
	if err != nil {
		return fmt.Errorf("MonitorUseCase - Archive - Window: %w", err)
	}

	var (
		closed   []entity.Visit
		previous int64
	)

	for _, h := range window.Hours {
		if !h.Start.Before(current) || h.Visits == 0 {
			continue
		}

		if h.Total < h.Visits {
			prior, err := uc.repo.PriorTotal(ctx, h.Start)
			if err != nil {
				return fmt.Errorf("MonitorUseCase - Archive - PriorTotal: %w", err)
			}

			if prior != nil {
				previous = max(previous, *prior)
			}

			h.Total = previous + h.Visits
		}

		previous = h.Total
		closed = append(closed, h)
	}

	return uc.repo.Archive(ctx, closed)
}

func (uc *UseCase) History(ctx context.Context, hours int) (*entity.History, error) {
	to := time.Now().UTC().Truncate(time.Hour).Add(time.Hour)

	window, err := uc.repo.Window(ctx, to)
	if err != nil {
		return nil, fmt.Errorf("MonitorUseCase - History - Window: %w", err)
	}

	var archived []entity.Visit

	hours = min(hours, _maxHours)

	from := to.Add(-time.Duration(max(0, hours)) * time.Hour)
	if hours > 0 && hours <= entity.DayHours {
		return aggregate(from, to, window, nil, nil), nil
	}

	if hours <= 0 {
		from = time.Time{}
	}

	archived, err = uc.repo.Hours(ctx, from, to)
	if err != nil {
		return nil, fmt.Errorf("MonitorUseCase - History - Hours: %w", err)
	}

	if hours <= 0 {
		from = to.Add(-_defaultHours * time.Hour)
		if len(archived) > 0 {
			from = archived[0].Start
		}
	}

	prior, err := uc.repo.PriorTotal(ctx, from)
	if err != nil {
		return nil, fmt.Errorf("MonitorUseCase - History - PriorTotal: %w", err)
	}

	return aggregate(from, to, window, archived, prior), nil
}

func aggregate(from, to time.Time, window *entity.Window, archived []entity.Visit, prior *int64) *entity.History {
	byHour := make(map[int64]entity.Visit)

	for _, h := range window.Hours {
		if !h.Start.Before(from) && h.Start.Before(to) {
			byHour[h.Start.Unix()] = entity.Visit{Start: h.Start, Visits: h.Visits}
		}
	}

	for _, h := range archived {
		byHour[h.Start.Unix()] = h
	}

	cumulative := window.Total
	for _, h := range byHour {
		cumulative -= h.Visits
	}

	cumulative = max(0, cumulative)
	if prior != nil {
		cumulative = *prior
	}

	hours := int(to.Sub(from) / time.Hour)
	buckets := min(_points, hours)

	points := make([]entity.Visit, buckets)
	for i := range points {
		start, end := i*hours/buckets, (i+1)*hours/buckets

		point := entity.Visit{Start: from.Add(time.Duration(start) * time.Hour)}
		for j := start; j < end; j++ {
			h := byHour[from.Add(time.Duration(j)*time.Hour).Unix()]
			cumulative = max(cumulative+h.Visits, h.Total)
			point.Visits += h.Visits
		}

		point.Total = cumulative
		points[i] = point
	}

	return &entity.History{Points: points, From: from, To: to}
}

func (uc *UseCase) Frequency(ctx context.Context) ([]entity.Frequency, error) {
	return uc.repo.Frequency(ctx, time.Now().UTC())
}

func (uc *UseCase) Hotspots(ctx context.Context, start time.Time) ([]entity.Hotspot, error) {
	latest := time.Now().UTC().Truncate(entity.FrequencyInterval)
	if !start.Equal(start.Truncate(entity.FrequencyInterval)) || start.After(latest) || !start.After(latest.Add(-entity.FrequencyCount*entity.FrequencyInterval)) {
		return nil, entity.ErrInvalidInput
	}

	return uc.repo.Hotspots(ctx, start.UTC())
}
