package hydra

import (
	"context"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const _tracerName = "github.com/evrone/go-clean-template/internal/repo/webapi/hydra"

type tracedHydra struct{ next repo.Hydra }

func newTraced(next repo.Hydra) repo.Hydra { return &tracedHydra{next: next} }
func endSpan(span trace.Span, err error) {
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
	}

	span.End()
}

func (t *tracedHydra) Clients(ctx context.Context, token string) (*entity.OIDCPage, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Hydra.Clients")
	result, err := t.next.Clients(ctx, token)
	endSpan(span, err)

	return result, err
}

func (t *tracedHydra) Client(ctx context.Context, id string) (*entity.OIDCClient, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Hydra.Client")
	result, err := t.next.Client(ctx, id)
	endSpan(span, err)

	return result, err
}

func (t *tracedHydra) SaveClient(ctx context.Context, client *entity.OIDCClient, create bool) (*entity.OIDCClient, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Hydra.SaveClient")
	result, err := t.next.SaveClient(ctx, client, create)
	endSpan(span, err)

	return result, err
}

func (t *tracedHydra) DeleteClient(ctx context.Context, id string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Hydra.DeleteClient")
	err := t.next.DeleteClient(ctx, id)
	endSpan(span, err)

	return err
}

func (t *tracedHydra) Authorization(ctx context.Context, stage, challenge string) (*entity.Authorization, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Hydra.Authorization")
	result, err := t.next.Authorization(ctx, stage, challenge)
	endSpan(span, err)

	return result, err
}

func (t *tracedHydra) Decide(ctx context.Context, decision *entity.Decision) (string, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Hydra.Decide")
	result, err := t.next.Decide(ctx, decision)
	endSpan(span, err)

	return result, err
}

func (t *tracedHydra) Revoke(ctx context.Context, sid, subject string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "Hydra.Revoke")
	err := t.next.Revoke(ctx, sid, subject)
	endSpan(span, err)

	return err
}
