package usecase_test

import (
	"context"
	"testing"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase/federation"
	"github.com/stretchr/testify/require"
	"go.uber.org/mock/gomock"
)

func loginProvider() *entity.Provider {
	return &entity.Provider{ID: "team", Name: "Team", Enabled: true, ConfigurationURL: _issuer + entity.DiscoveryPath, ClientID: "console", Scopes: []string{"openid"}, Dynamic: true, Revision: "v1"}
}

func TestFederationEnrollment(t *testing.T) {
	t.Parallel()
	ctrl := gomock.NewController(t)
	providers, flows, remote, users := NewMockProviderRepo(ctrl), NewMockLoginStore(ctrl), NewMockIdentityProvider(ctrl), NewMockUser(ctrl)
	uc := federation.New(providers, flows, remote, users, _issuer)
	p := loginProvider()
	identity := &entity.Identity{Issuer: _issuer, Subject: "123"}
	ctx := t.Context()

	providers.EXPECT().Find(gomock.Any(), p.ID).Return(p, nil).Times(5)
	remote.EXPECT().Start(gomock.Any(), p, gomock.Any(), gomock.Any()).Return(_authorization, nil)

	var (
		key     string
		attempt *entity.SignIn
	)

	flows.EXPECT().SaveSignIn(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, k string, a *entity.SignIn) error {
		key, attempt = k, a

		return nil
	}).Times(3)

	start, err := uc.Start(ctx, p.ID)
	require.NoError(t, err)
	require.NotEmpty(t, start.Binding)
	require.NotEmpty(t, attempt.Nonce)
	require.Equal(t, _issuer+"/oidc/callback/team", p.RedirectURI)
	req := &entity.LoginRequest{State: start.State, Binding: start.Binding, Code: "code", ProviderID: p.ID}
	firstKey := key
	flows.EXPECT().TakeSignIn(gomock.Any(), firstKey).Return(attempt, nil)
	remote.EXPECT().Exchange(gomock.Any(), p, req.Code, attempt).Return(identity, nil)
	users.EXPECT().LoginIdentity(gomock.Any(), identity, "", req.Client).Return(entity.Tokens{}, entity.ErrUserNotFound)

	result, err := uc.Callback(ctx, req)
	require.NoError(t, err)
	require.Nil(t, result.Tokens)
	require.Equal(t, attempt.ExpiresAt, result.EnrollmentDeadline)
	require.Equal(t, identity, attempt.Identity)
	require.NotEqual(t, firstKey, key)

	deadline := attempt.ExpiresAt

	flows.EXPECT().TakeSignIn(gomock.Any(), key).Return(attempt, nil).Times(2)

	req.Username = "taken"
	users.EXPECT().LoginIdentity(gomock.Any(), identity, req.Username, req.Client).Return(entity.Tokens{}, entity.ErrUserAlreadyExists)
	_, err = uc.Complete(ctx, req)
	require.ErrorIs(t, err, entity.ErrUserAlreadyExists)
	require.Equal(t, deadline, attempt.ExpiresAt)

	req.Username = "available"
	users.EXPECT().LoginIdentity(gomock.Any(), identity, req.Username, req.Client).Return(entity.Tokens{Access: "issued"}, nil)
	result, err = uc.Complete(ctx, req)
	require.NoError(t, err)
	require.Equal(t, "issued", result.Tokens.Access)
}

func TestFederationRejectsStaleLogin(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name     string
		enabled  bool
		revision string
		want     error
	}{
		{"disabled", false, "v1", entity.ErrNotFound},
		{"changed", true, "v2", entity.ErrInvalidCredentials},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			ctrl := gomock.NewController(t)
			providers, flows := NewMockProviderRepo(ctrl), NewMockLoginStore(ctrl)
			uc := federation.New(providers, flows, nil, nil, _issuer)
			p := loginProvider()
			p.Enabled, p.Revision = tc.enabled, tc.revision
			req := &entity.LoginRequest{State: "a", Binding: "b", ProviderID: p.ID, Username: "available"}
			attempt := &entity.SignIn{ProviderID: p.ID, Revision: "v1", ExpiresAt: time.Now().Add(time.Minute)}
			flows.EXPECT().TakeSignIn(gomock.Any(), gomock.Any()).Return(attempt, nil)
			providers.EXPECT().Find(gomock.Any(), p.ID).Return(p, nil)

			_, err := uc.Complete(t.Context(), req)
			require.ErrorIs(t, err, tc.want)
		})
	}
}

func TestLoginIdentity(t *testing.T) {
	t.Parallel()

	id := &entity.Identity{Issuer: _issuer, Subject: "admin"}

	for _, tc := range []struct {
		name, username         string
		disabled, found, taken bool
		want                   error
	}{
		{"no implicit registration", "", false, false, false, entity.ErrUserNotFound},
		{"no name linking", "admin", false, false, true, entity.ErrUserAlreadyExists},
		{"reject disabled", "", true, true, false, entity.ErrDisabled},
		{"existing binding cannot be enrolled again", "other", false, true, false, entity.ErrInvalidCredentials},
		{"returning identity", "", false, true, false, nil},
		{"new local account", "alice", false, false, false, nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			uc, r := newUserUseCase(t)

			row := entity.User{Disabled: tc.disabled, ID: _testUserID}
			expectIdentityLookup(r, id, &row, tc.found, tc.taken, tc.username)

			if tc.want == nil && !tc.found {
				r.EXPECT().Store(gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, user *entity.User) error {
					require.Equal(t, id, user.Identity)
					require.Equal(t, tc.username, user.Username)
					require.Empty(t, user.PasswordHash)
					require.Empty(t, user.Email)
					user.ID = _testUserID

					return nil
				})
			}

			if tc.want == nil {
				r.EXPECT().StartSession(gomock.Any(), gomock.Any(), gomock.Any()).Return(nil)
			}

			tokens, err := uc.LoginIdentity(t.Context(), id, tc.username, entity.Client{})
			if tc.want != nil {
				require.ErrorIs(t, err, tc.want)
				require.Empty(t, tokens.Access)

				return
			}

			require.NoError(t, err)
			require.NotEmpty(t, tokens.Access)
			require.NotEmpty(t, tokens.Refresh)
		})
	}
}

func expectIdentityLookup(r *MockUserRepo, id *entity.Identity, row *entity.User, found, taken bool, username string) {
	if found {
		r.EXPECT().GetByIdentity(gomock.Any(), id).Return(*row, nil)

		return
	}

	r.EXPECT().GetByIdentity(gomock.Any(), id).Return(entity.User{}, entity.ErrUserNotFound)

	if username != "" {
		r.EXPECT().UsernameExists(gomock.Any(), username).Return(taken, nil)
	}
}
