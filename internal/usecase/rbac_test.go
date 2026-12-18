package usecase_test

import (
	"errors"
	"testing"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase/rbac"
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
			repo := NewMockRBACRepo(gomock.NewController(t))

			var hash string

			repo.EXPECT().Initialize(gomock.Any(), gomock.Cond(func(h string) bool {
				hash = h

				return h != ""
			}), []string{"user:query"}).Return(tc.temporary, nil)

			password, err := rbac.New(repo, []entity.Permission{{Code: "user:query"}}).Initialize(t.Context())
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
			repo := NewMockRBACRepo(gomock.NewController(t))
			directory := &entity.Directory{
				Organizations: []*entity.Organization{{ID: 1, Code: entity.GlobalCode, Status: entity.Enabled}, {ID: 2, Code: "tenant", Status: entity.Enabled}},
				Permissions:   map[string]int64{entity.OrgQuery: 1, entity.OrgRemove: 2},
				Roles: map[int64]*entity.Role{
					1: {OrganizationID: 1, Privileged: true, PermissionIDs: []int64{1, 2}, Status: entity.Enabled},
					2: {OrganizationID: 2, PermissionIDs: []int64{1}, Status: entity.Enabled},
					3: {OrganizationID: 2, PermissionIDs: []int64{1}, Status: entity.Disabled},
				},
			}
			repo.EXPECT().Account(gomock.Any(), _testUserID).Return(&entity.Account{ID: _testUserID, Status: entity.Enabled, RoleIDs: tc.roles}, nil)
			repo.EXPECT().Directory(gomock.Any()).Return(directory, nil)
			uc := rbac.New(repo, []entity.Permission{{Code: entity.OrgQuery}, {Code: entity.OrgRemove, Scope: entity.PrivilegedScope}})

			_, err := uc.Authorize(t.Context(), entity.Actor{ID: _testUserID, OrganizationID: tc.org, Permission: tc.permission})
			if !errors.Is(err, tc.want) {
				t.Errorf("Authorize(%s) = %v, want %v", tc.name, err, tc.want)
			}
		})
	}
}

func TestImageUploadValidation(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name, token string
		data        []byte
		want        error
	}{
		{name: "missing credential", want: entity.ErrForbidden},
		{name: "not a JPEG", token: "test", data: []byte("text"), want: entity.ErrInvalidInput},
		{name: "oversized", token: "test", data: make([]byte, entity.MaxImageSize+1), want: entity.ErrInvalidInput},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			uc := rbac.New(NewMockRBACRepo(gomock.NewController(t)), nil)
			if err := uc.StoreImage(t.Context(), "key", tc.token, tc.data); !errors.Is(err, tc.want) {
				t.Fatalf("StoreImage() = %v, want %v", err, tc.want)
			}
		})
	}
}
