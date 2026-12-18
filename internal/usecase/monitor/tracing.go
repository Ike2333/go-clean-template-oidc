package monitor

import (
	"context"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const _tracerName = "github.com/evrone/go-clean-template/internal/usecase/monitor"

type tracedUseCase struct{ next usecase.Monitor }

func newTraced(next usecase.Monitor) usecase.Monitor { return &tracedUseCase{next: next} }
func endSpan(span trace.Span, err error) {
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
	}

	span.End()
}

func (t *tracedUseCase) Record(ctx context.Context, event entity.Sample) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Monitor.Record")
	err := t.next.Record(ctx, event)
	endSpan(span, err)

	return err
}

func (t *tracedUseCase) Archive(ctx context.Context) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Monitor.Archive")
	err := t.next.Archive(ctx)
	endSpan(span, err)

	return err
}

func (t *tracedUseCase) History(ctx context.Context, hours int) (*entity.History, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Monitor.History")
	result, err := t.next.History(ctx, hours)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) Overview(ctx context.Context, tracked int) (*entity.Overview, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Monitor.Overview")
	result, err := t.next.Overview(ctx, tracked)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) Runtime(ctx context.Context) (*entity.Runtime, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Monitor.Runtime")
	result, err := t.next.Runtime(ctx)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) Frequency(ctx context.Context) ([]entity.Frequency, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Monitor.Frequency")
	result, err := t.next.Frequency(ctx)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) Hotspots(ctx context.Context, start time.Time) ([]entity.Hotspot, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Monitor.Hotspots")
	result, err := t.next.Hotspots(ctx, start)
	endSpan(span, err)

	return result, err
}
