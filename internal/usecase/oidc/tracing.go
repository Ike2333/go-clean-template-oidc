package oidc

import (
	"context"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const _tracerName = "github.com/evrone/go-clean-template/internal/usecase/oidc"

type tracedOIDC struct{ next usecase.OIDC }

func newTraced(next usecase.OIDC) usecase.OIDC { return &tracedOIDC{next: next} }
func endSpan(span trace.Span, err error) {
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
	}

	span.End()
}

func (t *tracedOIDC) Clients(ctx context.Context, token string) (*entity.OIDCPage, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "OIDC.Clients")
	result, err := t.next.Clients(ctx, token)
	endSpan(span, err)

	return result, err
}

func (t *tracedOIDC) Client(ctx context.Context, id string) (*entity.OIDCClient, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "OIDC.Client")
	result, err := t.next.Client(ctx, id)
	endSpan(span, err)

	return result, err
}

func (t *tracedOIDC) SaveClient(ctx context.Context, client *entity.OIDCClient, create bool) (*entity.OIDCClient, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "OIDC.SaveClient")
	result, err := t.next.SaveClient(ctx, client, create)
	endSpan(span, err)

	return result, err
}

func (t *tracedOIDC) DeleteClient(ctx context.Context, id string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "OIDC.DeleteClient")
	err := t.next.DeleteClient(ctx, id)
	endSpan(span, err)

	return err
}

func (t *tracedOIDC) Interact(ctx context.Context, input *entity.Interaction) (*entity.InteractionResult, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "OIDC.Interact")
	result, err := t.next.Interact(ctx, input)
	endSpan(span, err)

	return result, err
}

func (t *tracedOIDC) EndSession(ctx context.Context, session string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "OIDC.EndSession")
	err := t.next.EndSession(ctx, session)
	endSpan(span, err)

	return err
}
