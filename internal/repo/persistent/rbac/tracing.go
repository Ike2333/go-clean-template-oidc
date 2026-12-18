package rbac

import (
	"context"

	"github.com/evrone/go-clean-template/internal/entity"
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

func (t *tracedRepo) Directory(ctx context.Context) (*entity.Directory, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.Directory")
	result, err := t.next.Directory(ctx)
	endSpan(span, err)

	return result, err
}

func (t *tracedRepo) Account(ctx context.Context, id int64) (*entity.Account, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.Account")
	result, err := t.next.Account(ctx, id)
	endSpan(span, err)

	return result, err
}

func (t *tracedRepo) Accounts(ctx context.Context, query *entity.Query) (*entity.Page[entity.Account], error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.Accounts")
	result, err := t.next.Accounts(ctx, query)
	endSpan(span, err)

	return result, err
}

func (t *tracedRepo) Logs(ctx context.Context, query *entity.Query) (*entity.Page[entity.LoginLog], error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.Logs")
	result, err := t.next.Logs(ctx, query)
	endSpan(span, err)

	return result, err
}

func (t *tracedRepo) Mutate(ctx context.Context, fn func(repo.RBACRepo) error) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.Mutate")
	err := t.next.Mutate(ctx, fn)
	endSpan(span, err)

	return err
}

func (t *tracedRepo) SaveOrganization(ctx context.Context, org *entity.Organization, cascade bool) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.SaveOrganization")
	err := t.next.SaveOrganization(ctx, org, cascade)
	endSpan(span, err)

	return err
}

func (t *tracedRepo) SaveRole(ctx context.Context, role *entity.Role) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.SaveRole")
	err := t.next.SaveRole(ctx, role)
	endSpan(span, err)

	return err
}

func (t *tracedRepo) SaveAccount(ctx context.Context, account *entity.Account, hash, creator string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.SaveAccount")
	err := t.next.SaveAccount(ctx, account, hash, creator)
	endSpan(span, err)

	return err
}

func (t *tracedRepo) Remove(ctx context.Context, kind string, ids []int64) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.Remove")
	err := t.next.Remove(ctx, kind, ids)
	endSpan(span, err)

	return err
}

func (t *tracedRepo) Reserve(ctx context.Context, ticket *entity.Upload) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.Reserve")
	err := t.next.Reserve(ctx, ticket)
	endSpan(span, err)

	return err
}

func (t *tracedRepo) StoreImage(ctx context.Context, key, digest string, data []byte) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.StoreImage")
	err := t.next.StoreImage(ctx, key, digest, data)
	endSpan(span, err)

	return err
}

func (t *tracedRepo) Image(ctx context.Context, key string) ([]byte, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.Image")
	result, err := t.next.Image(ctx, key)
	endSpan(span, err)

	return result, err
}

func (t *tracedRepo) Attach(ctx context.Context, owner, orgID int64, key, url string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.Attach")
	err := t.next.Attach(ctx, owner, orgID, key, url)
	endSpan(span, err)

	return err
}

func (t *tracedRepo) UsernameExists(ctx context.Context, name string) (bool, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "RBACRepo.UsernameExists")
	result, err := t.next.UsernameExists(ctx, name)
	endSpan(span, err)

	return result, err
}
