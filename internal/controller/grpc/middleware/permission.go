package middleware

import (
	"context"
	"errors"
	"strconv"

	v1 "github.com/evrone/go-clean-template/docs/proto/v1"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/pkg/logger"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

// Permissions maps unary RPCs to the same role grants as their REST equivalents.
func Permissions() map[string]string {
	return map[string]string{
		v1.TaskService_CreateTask_FullMethodName:     entity.TaskAdd,
		v1.TaskService_ListTasks_FullMethodName:      entity.TaskList,
		v1.TaskService_GetTask_FullMethodName:        entity.TaskDetail,
		v1.TaskService_UpdateTask_FullMethodName:     entity.TaskModify,
		v1.TaskService_TransitionTask_FullMethodName: entity.TaskTransition,
		v1.TaskService_DeleteTask_FullMethodName:     entity.TaskRemove,
		v1.Translation_Translate_FullMethodName:      entity.Translate,
		v1.Translation_GetHistory_FullMethodName:     entity.TranslationList,
	}
}

// PermissionInterceptor runs after authentication and checks the selected organization.
func PermissionInterceptor(authorize func(context.Context, entity.Actor) (*entity.Access, error), l logger.Interface) grpc.UnaryServerInterceptor {
	permissions := Permissions()

	return func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (any, error) {
		permission, protected := permissions[info.FullMethod]
		if !protected {
			return handler(ctx, req)
		}

		uid, ok := UserIDFromContext(ctx)
		if !ok {
			return nil, status.Error(codes.Unauthenticated, "unauthorized")
		}

		actor := entity.Actor{ID: uid, Permission: permission}

		org, err := selectedOrganization(ctx)
		if err != nil {
			return nil, err
		}

		actor.OrganizationID = org

		if _, err := authorize(ctx, actor); err != nil {
			l.Error(err, "grpc - permission")

			switch {
			case errors.Is(err, entity.ErrForbidden):
				return nil, status.Error(codes.PermissionDenied, "forbidden")
			case errors.Is(err, entity.ErrInvalidCredentials):
				return nil, status.Error(codes.Unauthenticated, "unauthorized")
			default:
				return nil, status.Error(codes.Internal, "internal server error")
			}
		}

		return handler(ctx, req)
	}
}

func selectedOrganization(ctx context.Context) (int64, error) {
	if values := metadata.ValueFromIncomingContext(ctx, "x-organization-id"); len(values) > 0 {
		id, err := strconv.ParseInt(values[0], 10, 64)
		if err != nil || id <= 0 || len(values) != 1 {
			return 0, status.Error(codes.InvalidArgument, "invalid organization")
		}

		return id, nil
	}

	return 0, nil
}
