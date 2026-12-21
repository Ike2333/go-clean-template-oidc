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
	"unicode"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/pkg/jwt"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

// UseCase -.
type UseCase struct {
	revoke usecase.RevokeSessions
	repo   repo.UserRepo
	jwt    *jwt.Manager
}

// New returns a User usecase instrumented with OpenTelemetry tracing spans.
func New(r repo.UserRepo, j *jwt.Manager, revoke usecase.RevokeSessions) usecase.User {
	return newTraced(&UseCase{
		repo: r,
		jwt:  j, revoke: revoke,
	})
}

// Register -.
func (uc *UseCase) Register(ctx context.Context, username, email, password string) (entity.User, error) {
	if strings.TrimSpace(password) == "" || len(password) > _maxPasswordBytes {
		return entity.User{}, entity.ErrInvalidInput
	}

	if err := uc.checkUsername(ctx, username); err != nil {
		return entity.User{}, err
	}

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

func (uc *UseCase) checkUsername(ctx context.Context, username string) error {
	if username == "" || strings.IndexFunc(username, unicode.IsSpace) >= 0 {
		return entity.ErrInvalidInput
	}

	exists, err := uc.repo.UsernameExists(ctx, username)
	if err != nil {
		return fmt.Errorf("UserUseCase - checkUsername: %w", err)
	}

	if exists {
		return entity.ErrUserAlreadyExists
	}

	return nil
}

// LoginIdentity accepts only a principal verified by the federation use case.
// An empty username looks up a binding. Only the explicit completion step can create one.
func (uc *UseCase) LoginIdentity(ctx context.Context, identity *entity.Identity, username string, client entity.Client) (entity.Tokens, error) {
	if identity == nil || identity.Subject == "" || identity.Issuer == "" {
		return entity.Tokens{}, entity.ErrInvalidCredentials
	}

	user, err := uc.repo.GetByIdentity(ctx, identity)
	if username == "" {
		if err != nil {
			return entity.Tokens{}, fmt.Errorf("UserUseCase - LoginIdentity - lookup: %w", err)
		}

		user.Identity = identity

		return uc.start(ctx, &user, client, "")
	}

	if err == nil {
		return entity.Tokens{}, entity.ErrInvalidCredentials
	}

	if !errors.Is(err, entity.ErrUserNotFound) {
		return entity.Tokens{}, fmt.Errorf("UserUseCase - LoginIdentity - lookup: %w", err)
	}

	if err := uc.checkUsername(ctx, username); err != nil {
		return entity.Tokens{}, err
	}

	now := time.Now().UTC()

	user = entity.User{Username: username, Identity: identity, CreatedAt: now, UpdatedAt: now}
	if err := uc.repo.Store(ctx, &user); err != nil {
		return entity.Tokens{}, fmt.Errorf("UserUseCase - LoginIdentity - Store: %w", err)
	}

	return uc.start(ctx, &user, client, "")
}

const (
	_maxPasswordBytes = 72
	_refreshPrefix    = "rt_live_"
	_sliding          = 7 * 24 * time.Hour
	_absolute         = 30 * 24 * time.Hour
	_entropy          = 32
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

func (uc *UseCase) Login(ctx context.Context, login *entity.Login) (entity.Tokens, error) {
	var (
		user entity.User
		err  error
	)
	if login.Username != "" {
		user, err = uc.repo.GetByUsername(ctx, strings.TrimSpace(login.Username))
	} else {
		user, err = uc.repo.GetByEmail(ctx, login.Email)
	}

	if errors.Is(err, entity.ErrUserNotFound) {
		return entity.Tokens{}, entity.ErrInvalidCredentials
	}

	if err != nil {
		return entity.Tokens{}, fmt.Errorf("UserUseCase - Login - account: %w", err)
	}

	if bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(login.Password)) != nil {
		return entity.Tokens{}, entity.ErrInvalidCredentials
	}

	return uc.start(ctx, &user, login.Client, login.LoginChallenge)
}

func (uc *UseCase) start(ctx context.Context, user *entity.User, client entity.Client, challenge string) (entity.Tokens, error) {
	raw, g := newGrant()

	if user.Disabled {
		return entity.Tokens{}, entity.ErrDisabled
	}

	g.Client = client

	g.UserID = user.ID
	if err := uc.repo.StartSession(ctx, user, &g); err != nil {
		return entity.Tokens{}, fmt.Errorf("UserUseCase - Login - StartSession: %w", err)
	}

	return uc.issue(raw, &g, challenge)
}

func (uc *UseCase) Refresh(ctx context.Context, token string, client entity.Client) (entity.Tokens, error) {
	if !strings.HasPrefix(token, _refreshPrefix) || len(token) != len(_refreshPrefix)+hex.EncodedLen(_entropy) {
		return entity.Tokens{}, entity.ErrInvalidCredentials
	}

	raw, g := newGrant()

	g.Client = client
	if err := uc.repo.RotateSession(ctx, digest(token), &g); err != nil {
		return entity.Tokens{}, fmt.Errorf("UserUseCase - Refresh - RotateSession: %w", err)
	}

	return uc.issue(raw, &g, "")
}

func (uc *UseCase) issue(raw string, g *entity.Grant, challenge string) (entity.Tokens, error) {
	access, err := uc.jwt.IssueFor(strconv.FormatInt(g.UserID, 10), g.ID, challenge)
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

func (uc *UseCase) UsernameAvailable(ctx context.Context, username string) (bool, error) {
	exists, err := uc.repo.UsernameExists(ctx, strings.TrimSpace(username))
	if err != nil {
		return false, fmt.Errorf("UserUseCase - UsernameAvailable: %w", err)
	}

	return !exists, nil
}

func (uc *UseCase) ChangePassword(ctx context.Context, id int64, oldPassword, newPassword string) error {
	user, err := uc.repo.GetByID(ctx, id)
	if err != nil {
		return fmt.Errorf("UserUseCase - ChangePassword - GetByID: %w", err)
	}

	if bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(oldPassword)) != nil || strings.TrimSpace(newPassword) == "" || len(newPassword) > _maxPasswordBytes {
		return entity.ErrInvalidInput
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("UserUseCase - ChangePassword - bcrypt: %w", err)
	}

	if err := uc.repo.ChangePassword(ctx, id, user.PasswordHash, string(hash)); err != nil {
		return err
	}

	if uc.revoke != nil {
		uc.revoke(ctx, id)
	}

	return nil
}
