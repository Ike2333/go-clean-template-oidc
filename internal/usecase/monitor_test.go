package usecase_test

import (
	"errors"
	"testing"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase/monitor"
	"go.uber.org/mock/gomock"
)

func TestMonitorHistory(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct{ hours, points int }{{hours: 1, points: 1}, {hours: 24, points: 12}, {hours: 120, points: 12}, {hours: 0, points: 12}} {
		repo := NewMockMonitorRepo(gomock.NewController(t))
		hour := time.Now().UTC().Truncate(time.Hour)
		live := entity.Visit{Start: hour, Visits: 3, Total: 10}
		repo.EXPECT().Window(gomock.Any(), gomock.Any()).Return(&entity.Window{Total: 10, Hours: []entity.Visit{live}}, nil)

		if tc.hours == 0 || tc.hours > 24 {
			older := entity.Visit{Start: hour.Add(-48 * time.Hour), Visits: 7, Total: 7}
			repo.EXPECT().Hours(gomock.Any(), gomock.Any(), gomock.Any()).Return([]entity.Visit{older, live}, nil)
		}

		result, err := monitor.New(repo).History(t.Context(), tc.hours)
		if err != nil || len(result.Points) != tc.points {
			t.Fatalf("History(%d) = %v, %v, want %d points", tc.hours, result, err, tc.points)
		}

		last := result.Points[len(result.Points)-1]
		if last.Total != 10 || last.Visits != 3 {
			t.Errorf("History(%d) last = %+v, want 3 visits and total 10", tc.hours, last)
		}
	}
}

func TestHotspotBounds(t *testing.T) {
	t.Parallel()

	uc := monitor.New(NewMockMonitorRepo(gomock.NewController(t)))
	for _, start := range []time.Time{{}, time.Now().Add(time.Hour), time.Now().Truncate(time.Hour).Add(time.Second)} {
		if _, err := uc.Hotspots(t.Context(), start); !errors.Is(err, entity.ErrInvalidInput) {
			t.Errorf("Hotspots(%s) = %v, want invalid input", start, err)
		}
	}
}
