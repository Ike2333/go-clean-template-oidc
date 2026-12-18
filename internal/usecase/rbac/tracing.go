package rbac

import (
	"context"

	"github.com/evrone/go-clean-template/internal/entity"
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

func (t *tracedUseCase) Authorize(ctx context.Context, actor entity.Actor) (*entity.Access, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.Authorize")
	result, err := t.next.Authorize(ctx, actor)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) Users(ctx context.Context, a *entity.Access, q *entity.Query) (*entity.Page[entity.Account], error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.Users")
	result, err := t.next.Users(ctx, a, q)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) User(ctx context.Context, a *entity.Access, id int64) (*entity.Account, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.User")
	result, err := t.next.User(ctx, a, id)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) Logs(ctx context.Context, q *entity.Query) (*entity.Page[entity.LoginLog], error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.Logs")
	result, err := t.next.Logs(ctx, q)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) Organization(ctx context.Context, actor entity.Actor, in *entity.OrganizationChange) (*entity.Organization, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.Organization")
	result, err := t.next.Organization(ctx, actor, in)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) Role(ctx context.Context, actor entity.Actor, in *entity.Role) (*entity.Role, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.Role")
	result, err := t.next.Role(ctx, actor, in)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) Account(ctx context.Context, actor entity.Actor, in *entity.AccountChange) (*entity.Account, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.Account")
	result, err := t.next.Account(ctx, actor, in)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) Remove(ctx context.Context, actor entity.Actor, ids []int64) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.Remove")
	err := t.next.Remove(ctx, actor, ids)
	endSpan(span, err)

	return err
}

func (t *tracedUseCase) Reserve(ctx context.Context, access *entity.Access, orgID int64, size int) (*entity.Upload, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.Reserve")
	result, err := t.next.Reserve(ctx, access, orgID, size)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) StoreImage(ctx context.Context, key, token string, data []byte) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.StoreImage")
	err := t.next.StoreImage(ctx, key, token, data)
	endSpan(span, err)

	return err
}

func (t *tracedUseCase) Image(ctx context.Context, key string) ([]byte, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.Image")
	result, err := t.next.Image(ctx, key)
	endSpan(span, err)

	return result, err
}

func (t *tracedUseCase) Attach(ctx context.Context, actor entity.Actor, orgID int64, key, url string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBAC.Attach")
	err := t.next.Attach(ctx, actor, orgID, key, url)
	endSpan(span, err)

	return err
}
