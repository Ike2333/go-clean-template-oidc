package federation

import (
	"context"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const _tracerName = "github.com/evrone/go-clean-template/internal/usecase/federation"

type traced struct{ next usecase.Federation }

func newTraced(next usecase.Federation) usecase.Federation { return &traced{next} }

func endSpan(span trace.Span, err error) {
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
	}

	span.End()
}

func (t *traced) Providers(ctx context.Context) ([]entity.Provider, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Federation.Providers")
	result, err := t.next.Providers(ctx)
	endSpan(span, err)

	return result, err
}

func (t *traced) Links(ctx context.Context) ([]entity.ProviderLink, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Federation.Links")
	result, err := t.next.Links(ctx)
	endSpan(span, err)

	return result, err
}

func (t *traced) Save(ctx context.Context, p *entity.Provider, create bool) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Federation.Save")
	err := t.next.Save(ctx, p, create)
	endSpan(span, err)

	return err
}

func (t *traced) Delete(ctx context.Context, id string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Federation.Delete")
	err := t.next.Delete(ctx, id)
	endSpan(span, err)

	return err
}

func (t *traced) Start(ctx context.Context, id string) (*entity.AuthorizationURL, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Federation.Start")
	result, err := t.next.Start(ctx, id)
	endSpan(span, err)

	return result, err
}

func (t *traced) Callback(ctx context.Context, req *entity.LoginRequest) (*entity.LoginResult, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Federation.Callback")
	result, err := t.next.Callback(ctx, req)
	endSpan(span, err)

	return result, err
}

func (t *traced) Complete(ctx context.Context, req *entity.LoginRequest) (*entity.LoginResult, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Federation.Complete")
	result, err := t.next.Complete(ctx, req)
	endSpan(span, err)

	return result, err
}
