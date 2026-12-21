// Package federation connects verified third-party identities to local accounts.
package federation

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/google/uuid"
)

const _lifetime = 10 * time.Minute

type UseCase struct {
	providers repo.ProviderRepo
	flows     repo.LoginStore
	remote    repo.IdentityProvider
	users     usecase.User
	origin    string
}

func New(providers repo.ProviderRepo, flows repo.LoginStore, remote repo.IdentityProvider, users usecase.User, origin string) usecase.Federation {
	return newTraced(&UseCase{providers, flows, remote, users, origin})
}

func (uc *UseCase) Providers(ctx context.Context) ([]entity.Provider, error) {
	rows, err := uc.providers.List(ctx)
	if err != nil {
		return nil, fmt.Errorf("federation - Providers: %w", err)
	}

	for i := range rows {
		if rows[i].Dynamic {
			rows[i].RedirectURI = rows[i].Callback(uc.origin)
		}
	}

	return rows, nil
}

func (uc *UseCase) Links(ctx context.Context) ([]entity.ProviderLink, error) {
	rows, err := uc.providers.List(ctx)
	if err != nil {
		return nil, fmt.Errorf("federation - Links: %w", err)
	}

	result := make([]entity.ProviderLink, 0, len(rows))
	for i := range rows {
		if rows[i].Enabled && rows[i].Valid(uc.origin) {
			result = append(result, entity.ProviderLink{ID: rows[i].ID, Name: rows[i].Name})
		}
	}

	return result, nil
}

func (uc *UseCase) Save(ctx context.Context, p *entity.Provider, create bool) error {
	if !p.Valid(uc.origin) || (create && strings.TrimSpace(p.Secret) == "") || (!create && uuid.Validate(p.Revision) != nil) {
		return entity.ErrInvalidInput
	}

	if p.Dynamic {
		p.RedirectURI = ""
	}

	if p.Audiences == nil {
		p.Audiences = []string{}
	}

	return uc.providers.Save(ctx, p, create)
}

func (uc *UseCase) Delete(ctx context.Context, id string) error {
	if !entity.ValidProviderID(id) {
		return entity.ErrInvalidInput
	}

	return uc.providers.Delete(ctx, id)
}

func (uc *UseCase) active(ctx context.Context, id string) (*entity.Provider, error) {
	if !entity.ValidProviderID(id) {
		return nil, entity.ErrInvalidInput
	}

	p, err := uc.providers.Find(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("federation - active: %w", err)
	}

	if !p.Enabled || !p.Valid(uc.origin) {
		return nil, entity.ErrNotFound
	}

	if p.Dynamic {
		p.RedirectURI = p.Callback(uc.origin)
	}

	return p, nil
}

// Separate the authorization and enrollment keys so a replay cannot consume the next step.
func flowKey(binding, state string, enroll bool) string {
	digest := sha256.Sum256([]byte(binding + "\x00" + state))
	if enroll {
		return "enroll:" + hex.EncodeToString(digest[:])
	}

	return "auth:" + hex.EncodeToString(digest[:])
}

func (uc *UseCase) Start(ctx context.Context, id string) (*entity.AuthorizationURL, error) {
	p, err := uc.active(ctx, id)
	if err != nil {
		return nil, err
	}

	attempt := &entity.SignIn{ProviderID: p.ID, Revision: p.Revision, Nonce: rand.Text(), ExpiresAt: time.Now().Add(_lifetime)}
	result := &entity.AuthorizationURL{State: uuid.NewString(), Binding: rand.Text(), MaxAge: int(_lifetime.Seconds())}

	result.URL, err = uc.remote.Start(ctx, p, result.State, attempt)
	if err != nil {
		return nil, fmt.Errorf("federation - Start: %w", err)
	}

	if err := uc.flows.SaveSignIn(ctx, flowKey(result.Binding, result.State, false), attempt); err != nil {
		return nil, fmt.Errorf("federation - Start - save: %w", err)
	}

	return result, nil
}

func (uc *UseCase) take(ctx context.Context, req *entity.LoginRequest, enroll bool) (*entity.SignIn, *entity.Provider, error) {
	if req.Binding == "" || req.State == "" {
		return nil, nil, entity.ErrInvalidCredentials
	}

	attempt, err := uc.flows.TakeSignIn(ctx, flowKey(req.Binding, req.State, enroll))
	if err != nil {
		return nil, nil, fmt.Errorf("federation - take: %w", err)
	}

	if attempt.ProviderID != req.ProviderID || !time.Now().Before(attempt.ExpiresAt) {
		return nil, nil, entity.ErrInvalidCredentials
	}

	p, err := uc.active(ctx, attempt.ProviderID)
	if err != nil {
		return nil, nil, err
	}

	if attempt.Revision != p.Revision {
		return nil, nil, entity.ErrInvalidCredentials
	}

	return attempt, p, nil
}

func (uc *UseCase) Callback(ctx context.Context, req *entity.LoginRequest) (*entity.LoginResult, error) {
	attempt, p, err := uc.take(ctx, req, false)
	if err != nil {
		return nil, err
	}

	identity, err := uc.remote.Exchange(ctx, p, req.Code, attempt)
	if err != nil {
		return nil, fmt.Errorf("federation - Exchange: %w", err)
	}

	// The token and JWKS exchanges can outlive a settings change.
	latest, err := uc.active(ctx, attempt.ProviderID)
	if err != nil {
		return nil, err
	}

	if latest.Revision != attempt.Revision || !time.Now().Before(attempt.ExpiresAt) {
		return nil, entity.ErrInvalidCredentials
	}

	tokens, err := uc.users.LoginIdentity(ctx, identity, "", req.Client)
	if errors.Is(err, entity.ErrUserNotFound) {
		pending := &entity.SignIn{ProviderID: p.ID, Revision: p.Revision, Identity: identity, ExpiresAt: attempt.ExpiresAt}
		if err := uc.flows.SaveSignIn(ctx, flowKey(req.Binding, req.State, true), pending); err != nil {
			return nil, fmt.Errorf("federation - pending: %w", err)
		}

		return &entity.LoginResult{EnrollmentDeadline: pending.ExpiresAt}, nil
	}

	if err != nil {
		return nil, fmt.Errorf("federation - Callback: %w", err)
	}

	return &entity.LoginResult{Tokens: &tokens}, nil
}

func (uc *UseCase) Complete(ctx context.Context, req *entity.LoginRequest) (*entity.LoginResult, error) {
	if req.Username == "" {
		return nil, entity.ErrInvalidInput
	}

	attempt, _, err := uc.take(ctx, req, true)
	if err != nil {
		return nil, err
	}

	tokens, err := uc.users.LoginIdentity(ctx, attempt.Identity, req.Username, req.Client)
	if errors.Is(err, entity.ErrUserAlreadyExists) || errors.Is(err, entity.ErrInvalidInput) {
		// A correctable name error can be retried only until the original deadline.
		if saveErr := uc.flows.SaveSignIn(ctx, flowKey(req.Binding, req.State, true), attempt); saveErr != nil {
			return nil, fmt.Errorf("federation - retry: %w", saveErr)
		}
	}

	if err != nil {
		return nil, fmt.Errorf("federation - Complete: %w", err)
	}

	return &entity.LoginResult{Tokens: &tokens}, nil
}
