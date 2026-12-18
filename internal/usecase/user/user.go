package user

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/pkg/jwt"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

// UseCase -.
type UseCase struct {
	repo repo.UserRepo
	jwt  *jwt.Manager
}

// New returns a User usecase instrumented with OpenTelemetry tracing spans.
func New(r repo.UserRepo, j *jwt.Manager) usecase.User {
	return newTraced(&UseCase{
		repo: r,
		jwt:  j,
	})
}

// Register -.
func (uc *UseCase) Register(ctx context.Context, username, email, password string) (entity.User, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return entity.User{}, fmt.Errorf("UserUseCase - Register - bcrypt.GenerateFromPassword: %w", err)
	}

	now := time.Now().UTC()

	user := entity.User{
		Username:     username,
		Email:        email,
		PasswordHash: string(hash),
		CreatedAt:    now,
		UpdatedAt:    now,
	}

	err = uc.repo.Store(ctx, &user)
	if err != nil {
		return entity.User{}, fmt.Errorf("UserUseCase - Register - uc.repo.Store: %w", err)
	}

	return user, nil
}

const (
	_refreshPrefix = "rt_live_"
	_sliding       = 7 * 24 * time.Hour
	_absolute      = 30 * 24 * time.Hour
	_entropy       = 32
)

func digest(raw string) string {
	h := sha256.Sum256([]byte(raw))

	return hex.EncodeToString(h[:])
}

func newGrant() (string, entity.Grant) {
	var data [_entropy]byte
	rand.Read(data[:])
	raw := _refreshPrefix + hex.EncodeToString(data[:])
	now := time.Now()

	return raw, entity.Grant{ID: uuid.NewString(), Digest: digest(raw), ExpiresAt: now.Add(_sliding), Deadline: now.Add(_absolute)}
}

func (uc *UseCase) Login(ctx context.Context, email, password string) (entity.Tokens, error) {
	user, err := uc.repo.GetByEmail(ctx, email)
	if errors.Is(err, entity.ErrUserNotFound) {
		return entity.Tokens{}, entity.ErrInvalidCredentials
	}

	if err != nil {
		return entity.Tokens{}, fmt.Errorf("UserUseCase - Login - GetByEmail: %w", err)
	}

	if bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)) != nil {
		return entity.Tokens{}, entity.ErrInvalidCredentials
	}

	raw, g := newGrant()

	g.UserID = user.ID
	if err := uc.repo.StartSession(ctx, &user, &g); err != nil {
		return entity.Tokens{}, fmt.Errorf("UserUseCase - Login - StartSession: %w", err)
	}

	return uc.issue(raw, &g)
}

func (uc *UseCase) Refresh(ctx context.Context, token string) (entity.Tokens, error) {
	if !strings.HasPrefix(token, _refreshPrefix) || len(token) != len(_refreshPrefix)+hex.EncodedLen(_entropy) {
		return entity.Tokens{}, entity.ErrInvalidCredentials
	}

	raw, g := newGrant()
	if err := uc.repo.RotateSession(ctx, digest(token), &g); err != nil {
		return entity.Tokens{}, fmt.Errorf("UserUseCase - Refresh - RotateSession: %w", err)
	}

	return uc.issue(raw, &g)
}

func (uc *UseCase) issue(raw string, g *entity.Grant) (entity.Tokens, error) {
	access, err := uc.jwt.Issue(strconv.FormatInt(g.UserID, 10), g.ID)
	if err != nil {
		return entity.Tokens{}, fmt.Errorf("UserUseCase - issue - jwt: %w", err)
	}

	ttl := time.Until(g.ExpiresAt)

	return entity.Tokens{Access: access, Refresh: raw, MaxAge: int(ttl.Round(time.Second) / time.Second), ExpiresIn: int64(min(uc.jwt.Lifetime(), ttl) / time.Second)}, nil
}

func (uc *UseCase) Logout(ctx context.Context, token, access string) error {
	_, id, err := uc.jwt.Session(access)
	if err != nil {
		id = ""
	}

	return uc.repo.RevokeSession(ctx, digest(token), id)
}

func (uc *UseCase) Authenticate(ctx context.Context, access string) (int64, error) {
	uid, id, err := uc.jwt.Session(access)
	if err != nil {
		return 0, entity.ErrInvalidCredentials
	}

	ok, err := uc.repo.SessionActive(ctx, uid, id)
	if err != nil {
		return 0, fmt.Errorf("UserUseCase - Authenticate - SessionActive: %w", err)
	}

	if !ok {
		return 0, entity.ErrInvalidCredentials
	}

	return uid, nil
}

// GetUser -.
func (uc *UseCase) GetUser(ctx context.Context, userID int64) (entity.User, error) {
	user, err := uc.repo.GetByID(ctx, userID)
	if err != nil {
		return entity.User{}, fmt.Errorf("UserUseCase - GetUser - uc.repo.GetByID: %w", err)
	}

	return user, nil
}
