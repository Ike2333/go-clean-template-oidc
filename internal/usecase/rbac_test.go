package usecase_test

import (
	"context"
	"errors"
	"testing"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/usecase/rbac"
	"github.com/stretchr/testify/require"
	"go.uber.org/mock/gomock"
	"golang.org/x/crypto/bcrypt"
)

func TestInitialize(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name      string
		temporary bool
	}{{name: "default", temporary: true}, {name: "custom"}} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			db := NewMockRBACRepo(gomock.NewController(t))

			var hash string

			db.EXPECT().Initialize(gomock.Any(), gomock.Cond(func(h string) bool {
				hash = h

				return h != ""
			}), []string{"user:query"}).Return(tc.temporary, nil)

			password, err := rbac.New(db, []entity.Permission{{Code: "user:query"}}, nil, nil).Initialize(t.Context())
			if err != nil || (password != "") != tc.temporary {
				t.Fatalf("Initialize(%s) = temporary %t, %v, want %t, nil", tc.name, password != "", err, tc.temporary)
			}

			if tc.temporary && bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) != nil {
				t.Error("Initialize(default) returned a password that does not match its hash")
			}
		})
	}
}

func TestAuthorize(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name       string
		org        int64
		roles      []int64
		permission string
		want       error
	}{
		{name: "unassigned", permission: entity.OrgQuery, want: entity.ErrForbidden},
		{name: "global grant", roles: []int64{1}, org: 2, permission: entity.OrgQuery},
		{name: "privilege outside global", roles: []int64{1}, org: 2, permission: entity.OrgRemove, want: entity.ErrForbidden},
		{name: "local member", roles: []int64{2}, org: 2, permission: entity.OrgQuery},
		{name: "unrelated organization", roles: []int64{2}, org: 1, permission: entity.OrgQuery, want: entity.ErrForbidden},
		{name: "disabled role", roles: []int64{3}, org: 2, permission: entity.OrgQuery, want: entity.ErrForbidden},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			db := NewMockRBACRepo(gomock.NewController(t))
			directory := &entity.Directory{
				Organizations: []*entity.Organization{{ID: 1, Code: entity.GlobalCode, Status: entity.Enabled}, {ID: 2, Code: "tenant", Status: entity.Enabled}},
				Permissions:   map[string]int64{entity.OrgQuery: 1, entity.OrgRemove: 2},
				Roles: map[int64]*entity.Role{
					1: {OrganizationID: 1, Privileged: true, PermissionIDs: []int64{1, 2}, Status: entity.Enabled},
					2: {OrganizationID: 2, PermissionIDs: []int64{1}, Status: entity.Enabled},
					3: {OrganizationID: 2, PermissionIDs: []int64{1}, Status: entity.Disabled},
				},
			}
			db.EXPECT().Account(gomock.Any(), _testUserID).Return(&entity.Account{ID: _testUserID, Status: entity.Enabled, RoleIDs: tc.roles}, nil)
			db.EXPECT().Directory(gomock.Any()).Return(directory, nil)
			uc := rbac.New(db, []entity.Permission{{Code: entity.OrgQuery}, {Code: entity.OrgRemove, Scope: entity.PrivilegedScope}}, nil, nil)

			_, err := uc.Authorize(t.Context(), entity.Actor{ID: _testUserID, OrganizationID: tc.org, Permission: tc.permission})
			if !errors.Is(err, tc.want) {
				t.Errorf("Authorize(%s) = %v, want %v", tc.name, err, tc.want)
			}
		})
	}
}

func TestCleanMedia(t *testing.T) {
	t.Parallel()
	ctrl := gomock.NewController(t)
	db := NewMockRBACRepo(ctrl)
	q := NewMockMediaQueue(ctrl)
	storage := NewMockMediaStorage(ctrl)
	uc := rbac.New(db, nil, &rbac.Media{Queue: q, Storage: storage}, nil)
	kept := entity.MediaObject{Scene: entity.Avatar, TargetID: 1}
	kept.Key = kept.NewKey(1)
	orphan := entity.MediaObject{Scene: entity.Logo, TargetID: 2}
	orphan.Key = orphan.NewKey(1)
	retry := entity.MediaObject{Scene: entity.Avatar, TargetID: 3}
	retry.Key = retry.NewKey(3)
	q.EXPECT().Claim(gomock.Any(), 100).Return([]entity.MediaObject{kept, orphan, retry}, nil)
	db.EXPECT().Mutate(gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, fn func(repo.RBACRepo) error) error { return fn(db) })
	db.EXPECT().References(gomock.Any(), entity.Avatar, []int64{1, 3}).Return(map[int64]string{1: kept.Key}, nil)
	db.EXPECT().References(gomock.Any(), entity.Logo, []int64{2}).Return(map[int64]string{}, nil)
	q.EXPECT().Acknowledge(gomock.Any(), []entity.MediaObject{kept}).Return(nil)
	storage.EXPECT().Delete(gomock.Any(), []string{orphan.Key, retry.Key}).Return(map[string]bool{retry.Key: true}, nil)
	q.EXPECT().Acknowledge(gomock.Any(), []entity.MediaObject{orphan}).Return(nil)
	require.NoError(t, uc.CleanMedia(t.Context()))
}

func TestConfirmMedia(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name            string
		matches         bool
		commitErr, want error
	}{
		{name: "mismatched metadata", want: entity.ErrConflict},
		{name: "rolled back", matches: true, commitErr: entity.ErrForbidden, want: entity.ErrForbidden},
		{name: "committed", matches: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			ctrl := gomock.NewController(t)
			db := NewMockRBACRepo(ctrl)
			q := NewMockMediaQueue(ctrl)
			storage := NewMockMediaStorage(ctrl)
			uc := rbac.New(db, nil, &rbac.Media{Queue: q, Storage: storage}, nil)
			actor := entity.Actor{ID: 1, Personal: true}
			obj := entity.MediaObject{Scene: entity.Avatar, TargetID: 1}
			obj.Key = obj.NewKey(1)

			db.EXPECT().Mutate(gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, fn func(repo.RBACRepo) error) error {
				if err := fn(db); err != nil {
					return err
				}

				return tc.commitErr
			})
			db.EXPECT().Account(gomock.Any(), actor.ID).Return(&entity.Account{ID: 1, Status: entity.Enabled}, nil)
			db.EXPECT().Directory(gomock.Any()).Return(&entity.Directory{}, nil)

			pending := obj
			q.EXPECT().Pending(gomock.Any(), &pending).Return(int64(10), nil)

			obj.Size = 10
			storage.EXPECT().Matches(gomock.Any(), &obj).Return(tc.matches, nil)

			if tc.matches {
				db.EXPECT().Attach(gomock.Any(), &obj).Return(nil)
			}

			if tc.want == nil {
				q.EXPECT().Confirmed(gomock.Any(), &obj).Return(nil)
			}

			require.ErrorIs(t, uc.Attach(t.Context(), actor, 0, obj.Key), tc.want)
		})
	}
}
