package user

import (
	"context"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

const _tracerName = "github.com/evrone/go-clean-template/internal/usecase/user"

// tracedUseCase wraps a User usecase with OpenTelemetry spans, closing the
// gap between transport spans (REST and gRPC) and repository spans.
type tracedUseCase struct {
	next usecase.User
}

// newTraced wraps a User usecase with tracing spans.
func newTraced(next usecase.User) usecase.User {
	return &tracedUseCase{next: next}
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

func (u *tracedUseCase) Register(ctx context.Context, username, email, password string) (entity.User, error) {
	ctx, span := startSpan(ctx, "UserUseCase.Register", attribute.String("user.email", email))

	result, err := u.next.Register(ctx, username, email, password)
	endSpan(span, err)

	return result, err
}

func (u *tracedUseCase) Login(ctx context.Context, login *entity.Login) (entity.Tokens, error) {
	ctx, span := startSpan(ctx, "UserUseCase.Login")

	result, err := u.next.Login(ctx, login)
	endSpan(span, err)

	return result, err
}

func (u *tracedUseCase) GetUser(ctx context.Context, userID int64) (entity.User, error) {
	ctx, span := startSpan(ctx, "UserUseCase.GetUser", attribute.Int64("user.id", userID))

	result, err := u.next.GetUser(ctx, userID)
	endSpan(span, err)

	return result, err
}

func (u *tracedUseCase) Refresh(ctx context.Context, token string, client entity.Client) (entity.Tokens, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "User.Refresh")
	result, err := u.next.Refresh(ctx, token, client)
	endSpan(span, err)

	return result, err
}

func (u *tracedUseCase) Logout(ctx context.Context, token, access string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "User.Logout")
	err := u.next.Logout(ctx, token, access)
	endSpan(span, err)

	return err
}

func (u *tracedUseCase) Authenticate(ctx context.Context, access string) (int64, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "User.Authenticate")
	result, err := u.next.Authenticate(ctx, access)
	endSpan(span, err)

	return result, err
}

func (u *tracedUseCase) UsernameAvailable(ctx context.Context, username string) (bool, error) {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "User.UsernameAvailable")
	result, err := u.next.UsernameAvailable(ctx, username)
	endSpan(span, err)

	return result, err
}

func (u *tracedUseCase) ChangePassword(ctx context.Context, id int64, oldPassword, newPassword string) error {
	ctx, span := otel.Tracer(_tracerName).Start(ctx, "User.ChangePassword")
	err := u.next.ChangePassword(ctx, id, oldPassword, newPassword)
	endSpan(span, err)

	return err
}

func (u *tracedUseCase) LoginIdentity(ctx context.Context, identity *entity.Identity, username string, client entity.Client) (entity.Tokens, error) {
	ctx, span := startSpan(ctx, "UserUseCase.LoginIdentity")
	result, err := u.next.LoginIdentity(ctx, identity, username, client)
	endSpan(span, err)

	return result, err
}
