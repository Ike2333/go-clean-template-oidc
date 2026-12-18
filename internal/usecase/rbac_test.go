package usecase_test

import (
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
