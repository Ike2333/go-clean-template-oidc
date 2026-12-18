package monitor

import (
	"context"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const _tracerName = "github.com/evrone/go-clean-template/internal/repo/persistent/monitor"

type tracedRepo struct{ next repo.VisitorRepo }

func newTraced(next repo.VisitorRepo) repo.VisitorRepo { return &tracedRepo{next: next} }
func endSpan(span trace.Span, err error) {
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
	}

	span.End()
}

func (t *tracedRepo) Archive(ctx context.Context, hours []entity.Visit) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "VisitorRepo.Archive")
	err := t.next.Archive(ctx, hours)
	endSpan(span, err)

	return err
}

func (t *tracedRepo) Hours(ctx context.Context, from, to time.Time) ([]entity.Visit, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "VisitorRepo.Hours")
	result, err := t.next.Hours(ctx, from, to)
	endSpan(span, err)

	return result, err
}

func (t *tracedRepo) PriorTotal(ctx context.Context, before time.Time) (*int64, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "VisitorRepo.PriorTotal")
	result, err := t.next.PriorTotal(ctx, before)
	endSpan(span, err)

	return result, err
}
