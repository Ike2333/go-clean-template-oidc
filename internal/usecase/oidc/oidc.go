// Package oidc applies platform authentication and consent policy to Hydra interactions.
package oidc

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/evrone/go-clean-template/pkg/jwt"
	"golang.org/x/crypto/bcrypt"
)

const (
	_denied    = "access_denied"
	_required  = "login_required"
	_authorize = "/oauth2/auth"
	_logout    = "/oauth2/sessions/logout"
	_profile   = "profile"
	_groups    = "groups"
)

type Options struct {
	Issuer, CookieKey string
	Remember          time.Duration
	Mappings          map[string]string
	Defaults          []string
}

type UseCase struct {
	provider repo.Hydra
	users    repo.UserRepo
	jwt      *jwt.Manager
	options  Options
}

func New(h repo.Hydra, users repo.UserRepo, j *jwt.Manager, opts *Options) usecase.OIDC {
	return newTraced(&UseCase{provider: h, users: users, jwt: j, options: *opts})
}

func (uc *UseCase) Clients(ctx context.Context, token string) (*entity.OIDCPage, error) {
	page, err := uc.provider.Clients(ctx, token)
	if err != nil {
		return nil, fmt.Errorf("OIDC - Clients: %w", err)
	}

	page.Issuer = uc.options.Issuer

	return page, nil
}

func (uc *UseCase) Client(ctx context.Context, id string) (*entity.OIDCClient, error) {
	if !entity.ValidClientID(id) {
		return nil, entity.ErrInvalidInput
	}

	return uc.provider.Client(ctx, id)
}

func (uc *UseCase) SaveClient(ctx context.Context, client *entity.OIDCClient, create bool) (*entity.OIDCClient, error) {
	if !client.Valid(create) {
		return nil, entity.ErrInvalidInput
	}

	return uc.provider.SaveClient(ctx, client, create)
}

func (uc *UseCase) DeleteClient(ctx context.Context, id string) error {
	if !entity.ValidClientID(id) {
		return entity.ErrInvalidInput
	}

	return uc.provider.DeleteClient(ctx, id)
}

type flow struct {
	*entity.Interaction
	request *entity.Authorization
	query   url.Values
	prompts []string
	subject string
}

func (uc *UseCase) Interact(ctx context.Context, in *entity.Interaction) (*entity.InteractionResult, error) {
	if !slices.Contains([]string{entity.OIDCLogin, entity.OIDCConsent, entity.OIDCLogout}, in.Stage) || strings.TrimSpace(in.Challenge) == "" {
		return nil, entity.ErrInvalidInput
	}

	req, err := uc.provider.Authorization(ctx, in.Stage, in.Challenge)
	if err != nil {
		return nil, fmt.Errorf("OIDC - Authorization: %w", err)
	}

	f := &flow{Interaction: in, request: req}
	if in.Access != nil {
		if in.Access.Account.Status != entity.Enabled {
			return nil, entity.ErrForbidden
		}

		f.subject = strconv.FormatInt(in.Access.Account.ID, 10)
	}

	if in.Stage == entity.OIDCLogout {
		return uc.logout(ctx, f)
	}

	return uc.authorize(ctx, f)
}

func (uc *UseCase) authorize(ctx context.Context, f *flow) (*entity.InteractionResult, error) {
	req := f.request

	var err error

	if req.ClientID == "" || !uc.endpoint(req.URL, _authorize) {
		return nil, entity.ErrOIDCUnavailable
	}

	_, raw, _ := strings.Cut(req.URL, "?")

	f.query, err = url.ParseQuery(raw)
	if err != nil || !f.supported() || f.denied() {
		return uc.reject(ctx, f, _denied)
	}

	f.prompts = strings.Fields(f.query.Get("prompt"))
	if f.needsLogin() {
		return uc.restart(ctx, f)
	}

	if f.Stage == entity.OIDCLogin {
		return uc.login(ctx, f)
	}

	return uc.consent(ctx, f)
}

func (uc *UseCase) endpoint(raw, path string) bool {
	base := strings.TrimSuffix(uc.options.Issuer, "/") + path

	return strings.HasPrefix(raw, base+"?") && !strings.ContainsAny(raw, "#\r\n\\")
}

func (f *flow) needsLogin() bool {
	return f.subject == "" || (f.Stage == entity.OIDCLogin && f.request.Skip && f.request.Subject != f.subject)
}

func (f *flow) denied() bool {
	return f.Allow != nil && !*f.Allow
}

func (f *flow) supported() bool {
	q := f.query
	if !slices.Equal(q["response_type"], []string{"code"}) || q.Has("resource") || q.Has("request") || q.Has("request_uri") || len(q["prompt"]) > 1 || len(q["max_age"]) > 1 {
		return false
	}

	for _, scope := range f.request.Scopes {
		if !slices.Contains([]string{"openid", _profile, "email", _groups}, scope) {
			return false
		}
	}

	return len(f.request.Audiences) == 0 && slices.Contains(f.request.Scopes, "openid")
}

func (uc *UseCase) restart(ctx context.Context, f *flow) (*entity.InteractionResult, error) {
	if slices.Contains(f.prompts, "none") {
		return uc.reject(ctx, f, _required)
	}

	if f.Stage == entity.OIDCLogin && f.request.Skip {
		prompt := "login"
		if slices.Contains(f.prompts, "consent") {
			prompt += " consent"
		}

		f.query.Set("prompt", prompt)
		base, _, _ := strings.Cut(f.request.URL, "?")

		return &entity.InteractionResult{RedirectTo: base + "?" + f.query.Encode()}, nil
	}

	return &entity.InteractionResult{ClientName: f.request.ClientName, Scopes: []string{}}, nil
}

func (uc *UseCase) login(ctx context.Context, f *flow) (*entity.InteractionResult, error) {
	if f.needsPassword() && !uc.jwt.AuthenticatedFor(f.Token, f.subject, f.Challenge) {
		return uc.reauthenticate(ctx, f)
	}

	return uc.acceptLogin(ctx, f)
}

func (f *flow) needsPassword() bool {
	return slices.Contains(f.prompts, "login") || slices.Contains(f.prompts, "select_account") || f.query.Get("max_age") == "0" || (!f.request.Skip && f.query.Has("max_age"))
}

func (uc *UseCase) reauthenticate(ctx context.Context, f *flow) (*entity.InteractionResult, error) {
	if slices.Contains(f.prompts, "none") {
		return uc.reject(ctx, f, _required)
	}

	if f.Password == "" {
		return &entity.InteractionResult{PasswordRequired: true, ClientName: f.request.ClientName, Scopes: []string{}}, nil
	}

	user, err := uc.users.GetByID(ctx, f.Access.Account.ID)
	if err != nil {
		return nil, fmt.Errorf("OIDC - login - GetByID: %w", err)
	}

	if user.Disabled || bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(f.Password)) != nil {
		return nil, entity.ErrForbidden
	}

	return uc.acceptLogin(ctx, f)
}

func (uc *UseCase) acceptLogin(ctx context.Context, f *flow) (*entity.InteractionResult, error) {
	if f.request.Session == "" {
		return nil, entity.ErrOIDCUnavailable
	}

	result, err := uc.finish(ctx, f, &entity.Decision{Subject: f.subject, Remember: true})
	if err != nil {
		return nil, err
	}

	result.Session = f.request.Session + "." + uc.signature(f.request.Session)

	return result, nil
}

func (f *flow) automaticConsent() bool {
	return !slices.Contains(f.prompts, "consent") && (f.request.Skip || f.request.SkipConsent)
}

func (uc *UseCase) consent(ctx context.Context, f *flow) (*entity.InteractionResult, error) {
	if f.subject != f.request.Subject {
		return uc.reject(ctx, f, _denied)
	}

	auto := f.automaticConsent()
	if !auto && slices.Contains(f.prompts, "none") {
		return uc.reject(ctx, f, "consent_required")
	}

	if !auto && f.Allow == nil {
		return &entity.InteractionResult{ClientName: f.request.ClientName, Scopes: f.request.Scopes}, nil
	}

	return uc.finish(ctx, f, &entity.Decision{Remember: !auto && f.Remember, Scopes: f.request.Scopes, Claims: uc.claims(f)})
}

func (uc *UseCase) claims(f *flow) map[string]any {
	claims := make(map[string]any)

	account := f.Access.Account
	if slices.Contains(f.request.Scopes, _profile) {
		claims["preferred_username"] = account.Username
	}

	if slices.Contains(f.request.Scopes, "email") && account.Email != nil && *account.Email != "" {
		claims["email"] = *account.Email
		claims["email_verified"] = false
	}

	if slices.Contains(f.request.Scopes, _groups) {
		if groups := uc.groups(f.Access); len(groups) > 0 {
			claims[_groups] = groups
		}
	}

	return claims
}

// Only emit explicitly mapped groups. Tenant role codes are not RustFS policy names.
func (uc *UseCase) groups(a *entity.Access) []string {
	var groups []string

	for _, id := range a.Account.RoleIDs {
		role := a.Directory.Roles[id]
		if role == nil || role.Status != entity.Enabled || role.DisabledByOrg {
			continue
		}

		if !globalRole(a, role) {
			continue
		}

		for group := range strings.SplitSeq(uc.options.Mappings[role.Code], ",") {
			if name := strings.TrimSpace(group); name != "" {
				groups = append(groups, name)
			}
		}
	}

	if len(groups) == 0 {
		return slices.Clone(uc.options.Defaults)
	}

	slices.Sort(groups)

	return slices.Compact(groups)
}

// Hydra may supply an origin-relative request URL. The final redirect must still be absolute.
func (uc *UseCase) validLogoutRequest(raw string) bool {
	if raw == "" {
		return true
	}

	if strings.HasPrefix(raw, "/") {
		raw = strings.TrimSuffix(uc.options.Issuer, "/") + raw
	}

	return raw == strings.TrimSuffix(uc.options.Issuer, "/")+_logout || uc.endpoint(raw, _logout)
}

func (uc *UseCase) logout(ctx context.Context, f *flow) (*entity.InteractionResult, error) {
	if !uc.validLogoutRequest(f.request.URL) {
		return nil, entity.ErrOIDCUnavailable
	}

	if f.subject != "" && f.request.Subject != "" && f.request.Subject != f.subject {
		if _, err := uc.reject(ctx, f, _denied); err != nil {
			return nil, err
		}

		return nil, entity.ErrForbidden
	}

	if f.Allow == nil {
		return &entity.InteractionResult{ClientName: f.request.ClientName, Scopes: []string{}}, nil
	}

	if !*f.Allow {
		return uc.reject(ctx, f, _denied)
	}

	return uc.finish(ctx, f, &entity.Decision{})
}

func (uc *UseCase) reject(ctx context.Context, f *flow, reason string) (*entity.InteractionResult, error) {
	return uc.finish(ctx, f, &entity.Decision{Reject: reason})
}

func (uc *UseCase) finish(ctx context.Context, f *flow, d *entity.Decision) (*entity.InteractionResult, error) {
	d.Stage, d.Challenge, d.Lifetime = f.Stage, f.Challenge, int(uc.options.Remember/time.Second)

	dest, err := uc.provider.Decide(ctx, d)
	if err != nil {
		return nil, fmt.Errorf("OIDC - Decide: %w", err)
	}

	path := _authorize

	if f.Stage == entity.OIDCLogout {
		if d.Reject != "" {
			return &entity.InteractionResult{Scopes: []string{}}, nil
		}

		path = _logout
	}

	if !uc.endpoint(dest, path) {
		return nil, entity.ErrOIDCUnavailable
	}

	return &entity.InteractionResult{RedirectTo: dest, Scopes: []string{}}, nil
}

func (uc *UseCase) signature(sid string) string {
	mac := hmac.New(sha256.New, []byte(uc.options.CookieKey))
	mac.Write([]byte("oidc-session:" + sid))

	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func (uc *UseCase) EndSession(ctx context.Context, session string) error {
	sid, proof, found := strings.Cut(session, ".")
	if !found || sid == "" || !hmac.Equal([]byte(proof), []byte(uc.signature(sid))) {
		return nil
	}

	return uc.provider.Revoke(ctx, sid, "")
}

func globalRole(a *entity.Access, role *entity.Role) bool {
	org := a.Organization(role.OrganizationID)

	return org != nil && org.Status == entity.Enabled && org.Code == entity.GlobalCode
}
