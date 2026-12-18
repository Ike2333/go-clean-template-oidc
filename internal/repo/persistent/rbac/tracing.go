package rbac

import (
	"context"

	"github.com/evrone/go-clean-template/internal/repo"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const _tracerName = "github.com/evrone/go-clean-template/internal/repo/persistent/rbac"

type tracedRepo struct{ next repo.RBACRepo }

func newTraced(next repo.RBACRepo) repo.RBACRepo { return &tracedRepo{next: next} }
func endSpan(span trace.Span, err error) {
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
	}

	span.End()
}

func (t *tracedRepo) Initialize(ctx context.Context, hash string, grants []string) (bool, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.Initialize")
	result, err := t.next.Initialize(ctx, hash, grants)
	endSpan(span, err)

	return result, err
}
