package integration_test

import (
	"net/http"
	"os"
	"testing"
	"time"

	v1 "github.com/evrone/go-clean-template/docs/proto/v1"
	"github.com/evrone/go-clean-template/internal/cache"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/repo/persistent/model"
	"github.com/evrone/go-clean-template/internal/repo/persistent/rbac"
	"github.com/evrone/go-clean-template/pkg/logger"
	"github.com/evrone/go-clean-template/pkg/postgres"
	"github.com/evrone/go-clean-template/pkg/redis"
	"github.com/google/uuid"
	"github.com/stretchr/testify/require"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/status"
	"gorm.io/gorm"
)

// Grant only the requested operations to the newly registered test account.
// Use the production mutation path so previously cached denials are invalidated.
func grantWorkspace(t *testing.T, grants ...string) {
	t.Helper()

	if len(grants) == 0 {
		grants = []string{entity.TaskAdd, entity.TaskList, entity.TaskDetail, entity.TaskModify, entity.TaskTransition, entity.TaskRemove, entity.Translate, entity.TranslationList}
	}

	ctx := t.Context()
	pg, err := postgres.New(os.Getenv("PG_URL"))
	require.NoError(t, err)

	defer pg.Close()

	client := redis.New("redis:6379", os.Getenv("REDIS_PASSWORD"))
	defer func() { require.NoError(t, client.Close()) }()

	store := cache.New(client, os.Getenv("APP_NAME"), time.Minute, logger.New("error"))
	backend := store.RBAC(rbac.New(pg))
	user, err := gorm.G[model.SysUser](pg.DB).Where("username = ?", sanitizeTestName(t)).First(ctx)
	require.NoError(t, err)
	directory, err := backend.Directory(ctx)
	require.NoError(t, err)

	org := entity.Organization{Name: "Integration", Code: uuid.NewString(), Status: entity.Enabled}
	role := entity.Role{Name: "Workspace", Code: uuid.NewString(), Status: entity.Enabled}

	for _, code := range grants {
		id := directory.Permissions[code]
		require.Positive(t, id)
		role.PermissionIDs = append(role.PermissionIDs, id)
	}

	require.NoError(t, backend.Mutate(ctx, func(tx repo.RBACRepo) error {
		if err := tx.SaveOrganization(ctx, &org, false); err != nil {
			return err
		}

		role.OrganizationID = org.ID
		if err := tx.SaveRole(ctx, &role); err != nil {
			return err
		}

		account, err := tx.Account(ctx, user.ID)
		if err != nil {
			return err
		}

		account.RoleIDs = []int64{role.ID}

		return tx.SaveAccount(ctx, account, "", "")
	}))
}

func TestWorkspacePermissions(t *testing.T) {
	token := registerAndLogin(t)
	conn, err := grpc.NewClient(grpcURL, grpc.WithTransportCredentials(insecure.NewCredentials()))

	require.NoError(t, err)
	defer func() { require.NoError(t, conn.Close()) }()

	ctx := grpcAuthCtx(t, token)
	tasks := v1.NewTaskServiceClient(conn)
	translations := v1.NewTranslationClient(conn)
	check := func(method, path string, want int) {
		t.Helper()
		resp, e := doAuthenticatedRequest(t.Context(), method, basePathV1+path, http.NoBody, token)
		require.NoError(t, e)
		require.NoError(t, resp.Body.Close())
		require.Equal(t, want, resp.StatusCode)
	}
	check(http.MethodGet, "/tasks/", http.StatusForbidden)
	check(http.MethodGet, "/translation/history", http.StatusForbidden)

	_, err = tasks.ListTasks(ctx, &v1.ListTasksRequest{})
	require.Equal(t, codes.PermissionDenied, status.Code(err))
	_, err = translations.GetHistory(ctx, &v1.GetHistoryRequest{})
	require.Equal(t, codes.PermissionDenied, status.Code(err))

	grantWorkspace(t, entity.TaskList, entity.TranslationList)
	check(http.MethodGet, "/tasks/", http.StatusOK)
	check(http.MethodGet, "/translation/history", http.StatusOK)
	check(http.MethodPost, "/tasks/", http.StatusForbidden)
	check(http.MethodPost, "/translation/do-translate", http.StatusForbidden)

	_, err = tasks.ListTasks(ctx, &v1.ListTasksRequest{})
	require.NoError(t, err)
	_, err = translations.GetHistory(ctx, &v1.GetHistoryRequest{})
	require.NoError(t, err)
	_, err = tasks.CreateTask(ctx, &v1.CreateTaskRequest{})
	require.Equal(t, codes.PermissionDenied, status.Code(err))
	_, err = translations.Translate(ctx, &v1.TranslateRequest{})
	require.Equal(t, codes.PermissionDenied, status.Code(err))
}
