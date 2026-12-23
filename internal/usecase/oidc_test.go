package usecase_test

import (
	"testing"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/usecase/oidc"
	"github.com/evrone/go-clean-template/pkg/jwt"
	"github.com/stretchr/testify/require"
	"go.uber.org/mock/gomock"
)

const (
	_issuer        = "https://login.example.org"
	_authorization = _issuer + "/oauth2/auth?response_type=code"
	_challenge     = "opaque"
)

func TestOIDCRegistration(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		uri   string
		valid bool
	}{
		{"https://app.example.org/return?app=1", true},
		{"http://localhost:9001/cb", true},
		{"http://app.docker.localhost:9001/cb", true},
		{"http://127.1.2.3:8080/cb", true},
		{"http://[::1]:8080/cb", true},
		{"http://notlocalhost/cb", false},
		{"http://localhost.example.org/cb", false},
		{"http://127.0.0.1.nip.io/cb", false},
		{"http://192.168.1.20:9001/cb", false},
		{"https://*.example.org", false},
		{"http://app.example.org", false},
		{"https://example.org/#callback", false},
		{"https://user@host", false},
		{"https://host:80000/cb", false},
	} {
		t.Run(tc.uri, func(t *testing.T) {
			t.Parallel()
			h := NewMockHydra(gomock.NewController(t))
			uc := oidc.New(h, nil, nil, &oidc.Options{})

			c := &entity.OIDCClient{ID: "service", Secret: "secret-example", Redirects: []string{tc.uri}}
			if tc.valid {
				h.EXPECT().SaveClient(gomock.Any(), c, true).Return(c, nil)
			}

			_, err := uc.SaveClient(t.Context(), c, true)
			if tc.valid {
				require.NoError(t, err)
			} else {
				require.ErrorIs(t, err, entity.ErrInvalidInput)
			}
		})
	}
}

func TestOIDCClientDevMode(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name string
		dev  bool
	}{
		{"default", false},
		{"development", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			h := NewMockHydra(gomock.NewController(t))
			uc := oidc.New(h, nil, nil, &oidc.Options{DevMode: tc.dev})
			h.EXPECT().Clients(gomock.Any(), "").Return(&entity.OIDCPage{}, nil)
			page, err := uc.Clients(t.Context(), "")
			require.NoError(t, err)
			require.Equal(t, tc.dev, page.DevMode)

			c := &entity.OIDCClient{
				ID: "portal", Secret: "secret-example",
				Redirects:       []string{"http://app.example.org/cb"},
				LogoutRedirects: []string{"http://app.example.org/logout"},
			}

			for _, create := range []bool{true, false} {
				if tc.dev {
					h.EXPECT().SaveClient(gomock.Any(), c, create).Return(c, nil)
				}

				_, err = uc.SaveClient(t.Context(), c, create)
				if tc.dev {
					require.NoError(t, err)
				} else {
					require.ErrorIs(t, err, entity.ErrInvalidInput)
				}
			}
		})
	}
}

func oidcAccount() *entity.Access {
	return &entity.Access{
		Account: &entity.Account{ID: 12, Status: entity.Enabled, Username: "sample", RoleIDs: []int64{1, 2, 3}},
		Directory: &entity.Directory{
			Organizations: []*entity.Organization{{ID: 1, Code: entity.GlobalCode, Status: entity.Enabled}, {ID: 2, Code: "tenant", Status: entity.Enabled}},
			Roles: map[int64]*entity.Role{
				1: {Code: "viewer", Status: entity.Enabled, OrganizationID: 1},
				2: {Code: "owner", Status: entity.Disabled, OrganizationID: 1},
				3: {Code: "owner", Status: entity.Enabled, OrganizationID: 2},
			},
		},
	}
}

func TestOIDCConsent(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name, sub, reject         string
		allow, groups, unassigned bool
	}{
		{"explicit", "12", "", true, true, false},
		{"no roles", "12", "", true, true, true},
		{"wrong user", "13", "access_denied", true, true, false},
		{"refuse", "12", "access_denied", false, false, false},
		{"minimal", "12", "", true, false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			h := NewMockHydra(gomock.NewController(t))
			uc := oidc.New(h, nil, nil, &oidc.Options{Issuer: _issuer, Mappings: map[string]string{"viewer": "readonly", "owner": "consoleAdmin"}})

			req := &entity.Authorization{ClientID: "service", Subject: tc.sub, URL: _authorization, Scopes: []string{"openid"}}
			if tc.groups {
				req.Scopes = append(req.Scopes, "groups")
			}

			h.EXPECT().Authorization(gomock.Any(), entity.OIDCConsent, _challenge).Return(req, nil)
			h.EXPECT().Decide(gomock.Any(), gomock.Cond(func(d *entity.Decision) bool {
				require.Equal(t, tc.reject, d.Reject)

				if tc.reject == "" && tc.groups && !tc.unassigned {
					require.Equal(t, map[string]any{"groups": []string{"readonly"}}, d.Claims)
				} else {
					require.Empty(t, d.Claims)
				}

				return true
			})).Return(_authorization, nil)

			access := oidcAccount()
			if tc.unassigned {
				access.Account.RoleIDs = nil
			}

			view, err := uc.Interact(t.Context(), &entity.Interaction{Access: access, Stage: entity.OIDCConsent, Challenge: _challenge, Allow: &tc.allow})
			require.NoError(t, err)
			require.Equal(t, _authorization, view.RedirectTo)
		})
	}
}

func TestOIDCLoginProof(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name, proof, redirect string
		invalid               bool
	}{
		{"other challenge", "different", "", false},
		{"bound password", _challenge, _authorization, false},
		{"untrusted redirect", _challenge, "https://login.example.org.evil.test/oauth2/auth?x", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			h := NewMockHydra(gomock.NewController(t))
			j := jwt.New("test", time.Minute)
			access, err := j.IssueFor("12", "local", tc.proof)
			require.NoError(t, err)

			uc := oidc.New(h, nil, j, &oidc.Options{Issuer: _issuer, CookieKey: "key"})
			req := &entity.Authorization{ClientID: "service", URL: _authorization + "&prompt=login", Scopes: []string{"openid"}, Session: "sid"}
			h.EXPECT().Authorization(gomock.Any(), entity.OIDCLogin, _challenge).Return(req, nil)

			if tc.redirect != "" {
				h.EXPECT().Decide(gomock.Any(), gomock.Any()).Return(tc.redirect, nil)
			}

			view, err := uc.Interact(t.Context(), &entity.Interaction{Access: oidcAccount(), Token: access, Stage: entity.OIDCLogin, Challenge: _challenge})
			if tc.invalid {
				require.ErrorIs(t, err, entity.ErrOIDCUnavailable)

				return
			}

			require.NoError(t, err)
			require.Equal(t, tc.redirect == "", view.PasswordRequired)

			if view.Session != "" {
				h.EXPECT().Revoke(gomock.Any(), "sid", "").Return(nil)
				require.NoError(t, uc.EndSession(t.Context(), view.Session+"bad"))
				require.NoError(t, uc.EndSession(t.Context(), view.Session))
			}
		})
	}
}

func TestOIDCAnonymousDecision(t *testing.T) {
	t.Parallel()

	for _, stage := range []string{entity.OIDCLogin, entity.OIDCConsent} {
		t.Run(stage, func(t *testing.T) {
			t.Parallel()
			h := NewMockHydra(gomock.NewController(t))
			uc := oidc.New(h, nil, nil, &oidc.Options{Issuer: _issuer})
			req := &entity.Authorization{ClientID: "portal", ClientName: "Portal", URL: _authorization, Scopes: []string{"openid"}}
			h.EXPECT().Authorization(gomock.Any(), stage, _challenge).Return(req, nil).Times(2)
			in := &entity.Interaction{Stage: stage, Challenge: _challenge}
			result, err := uc.Interact(t.Context(), in)
			require.NoError(t, err)
			require.Equal(t, "Portal", result.ClientName)
			require.Empty(t, result.RedirectTo)
			h.EXPECT().Decide(gomock.Any(), &entity.Decision{Stage: stage, Challenge: _challenge, Reject: "access_denied"}).Return(_authorization, nil)

			in.Allow = new(false)
			result, err = uc.Interact(t.Context(), in)
			require.NoError(t, err)
			require.Equal(t, _authorization, result.RedirectTo)
		})
	}
}

func TestOIDCLogout(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		path  string
		valid bool
	}{
		{"/oauth2/sessions/logout?client_id=portal", true},
		{_issuer + "/oauth2/sessions/logout", true},
		{"//other.example/oauth2/sessions/logout", false},
		{"/oauth2/sessions/logout?x#callback", false},
	} {
		t.Run(tc.path, func(t *testing.T) {
			t.Parallel()
			h := NewMockHydra(gomock.NewController(t))
			uc := oidc.New(h, nil, nil, &oidc.Options{Issuer: _issuer})
			req := &entity.Authorization{URL: tc.path, Subject: "12"}
			h.EXPECT().Authorization(gomock.Any(), entity.OIDCLogout, _challenge).Return(req, nil)

			dest := _issuer + "/oauth2/sessions/logout?logout_verifier=abc"
			if tc.valid {
				h.EXPECT().Decide(gomock.Any(), gomock.Any()).Return(dest, nil)
			}

			result, err := uc.Interact(t.Context(), &entity.Interaction{Stage: entity.OIDCLogout, Challenge: _challenge, Access: oidcAccount(), Allow: new(true)})
			if !tc.valid {
				require.ErrorIs(t, err, entity.ErrOIDCUnavailable)

				return
			}

			require.NoError(t, err)
			require.Equal(t, dest, result.RedirectTo)
		})
	}
}
