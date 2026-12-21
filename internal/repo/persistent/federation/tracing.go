package federation

import (
	"context"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const _tracerName = "github.com/evrone/go-clean-template/internal/repo/persistent/federation"

type traced struct{ next repo.ProviderRepo }

func newTraced(next repo.ProviderRepo) repo.ProviderRepo { return &traced{next} }

func endSpan(span trace.Span, err error) {
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
	}

	span.End()
}

func (t *traced) List(ctx context.Context) ([]entity.Provider, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "ProviderRepo.List")
	result, err := t.next.List(ctx)
	endSpan(span, err)

	return result, err
}

func (t *traced) Find(ctx context.Context, id string) (*entity.Provider, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "ProviderRepo.Find")
	result, err := t.next.Find(ctx, id)
	endSpan(span, err)

	return result, err
}

func (t *traced) Save(ctx context.Context, p *entity.Provider, create bool) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "ProviderRepo.Save")
	err := t.next.Save(ctx, p, create)
	endSpan(span, err)

	return err
}

func (t *traced) Delete(ctx context.Context, id string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "ProviderRepo.Delete")
	err := t.next.Delete(ctx, id)
	endSpan(span, err)

	return err
}
