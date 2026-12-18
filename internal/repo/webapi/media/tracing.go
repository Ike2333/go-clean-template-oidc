package media

import (
	"context"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const _tracerName = "github.com/evrone/go-clean-template/internal/repo/webapi/media"

type tracedRepo struct{ next repo.MediaStorage }

func newTraced(next repo.MediaStorage) repo.MediaStorage { return &tracedRepo{next: next} }
func endSpan(span trace.Span, err error) {
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
	}

	span.End()
}

func (t *tracedRepo) Initialize(ctx context.Context) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "MediaStorage.Initialize")
	err := t.next.Initialize(ctx)
	endSpan(span, err)

	return err
}

func (t *tracedRepo) Presign(ctx context.Context, obj *entity.MediaObject, ttl time.Duration) (*entity.Upload, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "MediaStorage.Presign")
	result, err := t.next.Presign(ctx, obj, ttl)
	endSpan(span, err)

	return result, err
}

func (t *tracedRepo) Matches(ctx context.Context, obj *entity.MediaObject) (bool, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "MediaStorage.Matches")
	result, err := t.next.Matches(ctx, obj)
	endSpan(span, err)

	return result, err
}

func (t *tracedRepo) Delete(ctx context.Context, keys []string) (map[string]bool, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "MediaStorage.Delete")
	result, err := t.next.Delete(ctx, keys)
	endSpan(span, err)

	return result, err
}
