package user

import (
	"context"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const _tracerName = "github.com/evrone/go-clean-template/internal/repo/persistent/user"

// tracedRepo wraps a UserRepo with OpenTelemetry spans.
type tracedRepo struct {
	next repo.UserRepo
}

func newTraced(next repo.UserRepo) repo.UserRepo {
	return &tracedRepo{next: next}
}

func startSpan(ctx context.Context, name string, attrs ...attribute.KeyValue) (context.Context, trace.Span) {
	return otel.Tracer(_tracerName).Start(ctx, name, trace.WithAttributes(attrs...))
}

func endSpan(span trace.Span, err error) {
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
	}

	span.End()
}

func (r *tracedRepo) Store(ctx context.Context, user *entity.User) error {
	ctx, span := startSpan(ctx, "UserRepo.Store")

	err := r.next.Store(ctx, user)
	if err == nil {
		span.SetAttributes(attribute.Int64("user.id", user.ID))
	}

	endSpan(span, err)

	return err
}

func (r *tracedRepo) GetByID(ctx context.Context, id int64) (entity.User, error) {
	ctx, span := startSpan(ctx, "UserRepo.GetByID", attribute.Int64("user.id", id))

	result, err := r.next.GetByID(ctx, id)
	endSpan(span, err)

	return result, err
}

func (r *tracedRepo) GetByEmail(ctx context.Context, email string) (entity.User, error) {
	ctx, span := startSpan(ctx, "UserRepo.GetByEmail", attribute.String("user.email", email))

	result, err := r.next.GetByEmail(ctx, email)
	endSpan(span, err)

	return result, err
}

func (r *tracedRepo) StartSession(ctx context.Context, user *entity.User, grant *entity.Grant) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "UserRepo.StartSession")
	err := r.next.StartSession(ctx, user, grant)
	endSpan(span, err)

	return err
}

func (r *tracedRepo) RotateSession(ctx context.Context, digest string, grant *entity.Grant) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "UserRepo.RotateSession")
	err := r.next.RotateSession(ctx, digest, grant)
	endSpan(span, err)

	return err
}

func (r *tracedRepo) RevokeSession(ctx context.Context, digest, id string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "UserRepo.RevokeSession")
	err := r.next.RevokeSession(ctx, digest, id)
	endSpan(span, err)

	return err
}

func (r *tracedRepo) SessionActive(ctx context.Context, userID int64, id string) (bool, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "UserRepo.SessionActive")
	result, err := r.next.SessionActive(ctx, userID, id)
	endSpan(span, err)

	return result, err
}

func (r *tracedRepo) GetByUsername(ctx context.Context, name string) (entity.User, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "UserRepo.GetByUsername")
	result, err := r.next.GetByUsername(ctx, name)
	endSpan(span, err)

	return result, err
}

func (r *tracedRepo) ChangePassword(ctx context.Context, id int64, oldHash, newHash string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "UserRepo.ChangePassword")
	err := r.next.ChangePassword(ctx, id, oldHash, newHash)
	endSpan(span, err)

	return err
}

func (r *tracedRepo) UsernameExists(ctx context.Context, name string) (bool, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "UserRepo.UsernameExists")
	result, err := r.next.UsernameExists(ctx, name)
	endSpan(span, err)

	return result, err
}

func (r *tracedRepo) WalkUsernames(ctx context.Context, visit func(string) error) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "UserRepo.WalkUsernames")
	err := r.next.WalkUsernames(ctx, visit)
	endSpan(span, err)

	return err
}

func (r *tracedRepo) GetByIdentity(ctx context.Context, identity *entity.Identity) (entity.User, error) {
	ctx, span := startSpan(ctx, "UserRepo.GetByIdentity")
	result, err := r.next.GetByIdentity(ctx, identity)
	endSpan(span, err)

	return result, err
}
