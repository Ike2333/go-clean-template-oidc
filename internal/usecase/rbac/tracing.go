package rbac

import (
	"context"

	"github.com/evrone/go-clean-template/internal/usecase"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const _tracerName = "github.com/evrone/go-clean-template/internal/usecase/rbac"

type tracedUseCase struct{ next usecase.RBAC }

func newTraced(next usecase.RBAC) usecase.RBAC { return &tracedUseCase{next: next} }
func endSpan(span trace.Span, err error) {
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
	}

	span.End()
}

func (t *tracedUseCase) Initialize(ctx context.Context) (string, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.Initialize")
	result, err := t.next.Initialize(ctx)
	endSpan(span, err)

	return result, err
}
