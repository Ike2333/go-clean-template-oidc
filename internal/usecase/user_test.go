package usecase_test

import (
	"context"
	"testing"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/internal/usecase/user"
	"github.com/evrone/go-clean-template/pkg/jwt"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/mock/gomock"
	"golang.org/x/crypto/bcrypt"
)

const _testUserID int64 = 123

func newUserUseCase(t *testing.T) (usecase.User, *MockUserRepo) {
	t.Helper()

	ctrl := gomock.NewController(t)

	repo := NewMockUserRepo(ctrl)
	jwtManager := jwt.New("test-secret", time.Hour)
	useCase := user.New(repo, jwtManager, nil)

	return useCase, repo
}

func TestRegister(t *testing.T) {
	t.Parallel()

	t.Run("register success", func(t *testing.T) {
		t.Parallel()

		uc, repo := newUserUseCase(t)
		repo.EXPECT().UsernameExists(gomock.Any(), "testuser").Return(false, nil)
		repo.EXPECT().Store(gomock.Any(), gomock.Any()).Do(func(_ context.Context, stored *entity.User) {
			if stored.ID != 0 {
				t.Errorf("Register assigned ID %d before Store, want 0", stored.ID)
			}

			stored.ID = _testUserID
		}).Return(nil)

		u, err := uc.Register(context.Background(), "testuser", "test@example.com", "password123")

		require.NoError(t, err)

		if u.ID != _testUserID {
			t.Errorf("Register returned ID %d, want %d from Store", u.ID, _testUserID)
		}

		assert.Equal(t, "testuser", u.Username)
		assert.Equal(t, "test@example.com", u.Email)
	})

	t.Run("reject existing username before insert", func(t *testing.T) {
		t.Parallel()
		uc, r := newUserUseCase(t)
		r.EXPECT().UsernameExists(gomock.Any(), "registered").Return(true, nil)

		_, err := uc.Register(t.Context(), "registered", "", "password123")
		require.ErrorIs(t, err, entity.ErrUserAlreadyExists)
	})

	t.Run("register duplicate", func(t *testing.T) {
		t.Parallel()

		uc, repo := newUserUseCase(t)
		repo.EXPECT().UsernameExists(gomock.Any(), "testuser").Return(false, nil)
		repo.EXPECT().Store(gomock.Any(), gomock.Any()).Return(entity.ErrUserAlreadyExists)

		_, err := uc.Register(context.Background(), "testuser", "test@example.com", "password123")

		require.ErrorIs(t, err, entity.ErrUserAlreadyExists)
	})
}

func TestLogin(t *testing.T) {
	t.Parallel()

	t.Run("login success", func(t *testing.T) {
		t.Parallel()

		uc, repo := newUserUseCase(t)
		hash, err := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.DefaultCost)
		require.NoError(t, err)

		storedUser := entity.User{
			ID: _testUserID, Username: "testuser",
			Email: "test@example.com", PasswordHash: string(hash),
		}
		repo.EXPECT().GetByEmail(gomock.Any(), "test@example.com").Return(storedUser, nil)

		repo.EXPECT().StartSession(gomock.Any(), &storedUser, gomock.Any()).Return(nil)

		token, err := uc.Login(context.Background(), &entity.Login{Email: "test@example.com", Password: "password123"})

		require.NoError(t, err)

		subject, err := jwt.New("test-secret", time.Hour).ParseToken(token.Access)
		if err != nil || subject != "123" {
			t.Errorf("ParseToken(Login()) = (%q, %v), want (123, nil)", subject, err)
		}
	})

	t.Run("login wrong password", func(t *testing.T) {
		t.Parallel()

		uc, repo := newUserUseCase(t)
		hash, err := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.DefaultCost)
		require.NoError(t, err)

		storedUser := entity.User{
			ID: _testUserID, Username: "testuser",
			Email: "test@example.com", PasswordHash: string(hash),
		}
		repo.EXPECT().GetByEmail(gomock.Any(), "test@example.com").Return(storedUser, nil)

		token, err := uc.Login(context.Background(), &entity.Login{Email: "test@example.com", Password: "wrongpassword"})

		require.ErrorIs(t, err, entity.ErrInvalidCredentials)
		assert.Empty(t, token)
	})

	t.Run("login user not found", func(t *testing.T) {
		t.Parallel()

		uc, repo := newUserUseCase(t)
		repo.EXPECT().GetByEmail(gomock.Any(), "notfound@example.com").Return(entity.User{}, entity.ErrUserNotFound)

		token, err := uc.Login(context.Background(), &entity.Login{Email: "notfound@example.com", Password: "password123"})

		require.ErrorIs(t, err, entity.ErrInvalidCredentials)
		assert.Empty(t, token)
	})
}

func TestGetUser(t *testing.T) {
	t.Parallel()

	expectedUser := entity.User{
		ID:       _testUserID,
		Username: "testuser",
		Email:    "test@example.com",
	}

	t.Run("get user success", func(t *testing.T) {
		t.Parallel()

		uc, repo := newUserUseCase(t)
		repo.EXPECT().GetByID(gomock.Any(), _testUserID).Return(expectedUser, nil)

		u, err := uc.GetUser(context.Background(), _testUserID)

		require.NoError(t, err)
		assert.Equal(t, expectedUser, u)
	})

	t.Run("get user not found", func(t *testing.T) {
		t.Parallel()

		uc, repo := newUserUseCase(t)
		repo.EXPECT().GetByID(gomock.Any(), int64(999)).Return(entity.User{}, entity.ErrUserNotFound)

		_, err := uc.GetUser(context.Background(), int64(999))

		require.ErrorIs(t, err, entity.ErrUserNotFound)
	})
}

func TestGetUser_GenericError(t *testing.T) {
	t.Parallel()

	uc, repo := newUserUseCase(t)

	repo.EXPECT().GetByID(gomock.Any(), _testUserID).Return(entity.User{}, errInternalServErr)

	_, err := uc.GetUser(context.Background(), _testUserID)

	require.Error(t, err)
	require.ErrorIs(t, err, errInternalServErr)
}

func TestUsernameAvailable(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name      string
		err       error
		available bool
	}{{name: "taken"}, {name: "new", available: true}} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			uc, r := newUserUseCase(t)
			r.EXPECT().UsernameExists(gomock.Any(), tc.name).Return(!tc.available, tc.err)

			got, err := uc.UsernameAvailable(t.Context(), tc.name)
			if err != nil || got != tc.available {
				t.Errorf("UsernameAvailable(%q) = %t,%v, want %t,nil", tc.name, got, err, tc.available)
			}
		})
	}
}
