// Package federation implements OpenID Connect authorization code login.
package federation

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"slices"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"golang.org/x/oauth2"
)

const _timeout = 10 * time.Second

type Client struct{ http *http.Client }

func New() repo.IdentityProvider {
	return &Client{http: &http.Client{Timeout: _timeout, CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }}}
}

func secureEndpoint(endpoint string) bool {
	u, err := url.Parse(endpoint)

	return err == nil && u.Scheme == "https" && u.Hostname() != "" && u.User == nil && u.Fragment == ""
}

func discover(ctx context.Context, p *entity.Provider, attempt *entity.SignIn) (*oidc.Provider, *oauth2.Config, error) {
	// Both issuer spellings resolve to the same discovery URL. Pin the exact
	// issuer advertised on the first request for the rest of this transaction.
	issuer := attempt.Issuer
	if issuer == "" {
		issuer = p.Issuer()
	}

	provider, err := oidc.NewProvider(ctx, issuer)
	if mismatch, ok := errors.AsType[*oidc.IssuerMismatchError](err); ok && attempt.Issuer == "" && mismatch.Discovered == issuer+"/" {
		issuer = mismatch.Discovered
		provider, err = oidc.NewProvider(ctx, issuer)
	}

	if err != nil {
		return nil, nil, entity.ErrOIDCUnavailable
	}

	attempt.Issuer = issuer
	endpoint := provider.Endpoint()

	var metadata struct {
		Keys string `json:"jwks_uri"`
	}
	if provider.Claims(&metadata) != nil || !secureEndpoint(endpoint.AuthURL) || !secureEndpoint(endpoint.TokenURL) || !secureEndpoint(metadata.Keys) {
		return nil, nil, entity.ErrOIDCUnavailable
	}

	return provider, &oauth2.Config{ClientID: p.ClientID, ClientSecret: p.Secret, RedirectURL: p.RedirectURI, Scopes: p.Scopes, Endpoint: endpoint}, nil
}

func (c *Client) Start(ctx context.Context, p *entity.Provider, state string, attempt *entity.SignIn) (string, error) {
	_, cfg, err := discover(oidc.ClientContext(ctx, c.http), p, attempt)
	if err != nil {
		return "", err
	}

	attempt.Verifier = oauth2.GenerateVerifier()

	return cfg.AuthCodeURL(state, oidc.Nonce(attempt.Nonce), oauth2.S256ChallengeOption(attempt.Verifier)), nil
}

func (c *Client) Exchange(ctx context.Context, p *entity.Provider, code string, attempt *entity.SignIn) (*entity.Identity, error) {
	ctx = oidc.ClientContext(ctx, c.http)

	provider, cfg, err := discover(ctx, p, attempt)
	if err != nil {
		return nil, err
	}

	token, err := cfg.Exchange(ctx, code, oauth2.VerifierOption(attempt.Verifier))
	if err != nil {
		return nil, entity.ErrInvalidCredentials
	}

	raw, ok := token.Extra("id_token").(string)
	if !ok {
		return nil, entity.ErrInvalidCredentials
	}

	verified, err := provider.Verifier(&oidc.Config{ClientID: p.ClientID}).Verify(ctx, raw)
	if err != nil || !validToken(verified, p, attempt) {
		return nil, entity.ErrInvalidCredentials
	}

	return &entity.Identity{Issuer: verified.Issuer, Subject: verified.Subject}, nil
}

func validToken(token *oidc.IDToken, p *entity.Provider, attempt *entity.SignIn) bool {
	const maxSubject = 255
	if token.Issuer != attempt.Issuer || token.Subject == "" || len(token.Subject) > maxSubject || token.Nonce != attempt.Nonce || attempt.Nonce == "" || token.IssuedAt.IsZero() {
		return false
	}

	return validAudience(token, p)
}

func validAudience(token *oidc.IDToken, p *entity.Provider) bool {
	var claims struct {
		Party string `json:"azp"`
	}
	if token.Claims(&claims) != nil || claims.Party != "" && claims.Party != p.ClientID {
		return false
	}

	for _, aud := range token.Audience {
		if aud != p.ClientID && !slices.Contains(p.Audiences, aud) {
			return false
		}
	}

	return true
}
