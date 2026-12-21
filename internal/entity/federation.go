package entity

import (
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode"
)

const DiscoveryPath = "/.well-known/openid-configuration"

type Provider struct {
	ID               string   `json:"providerId"`
	Name             string   `json:"displayName"`
	Enabled          bool     `json:"enabled"`
	ConfigurationURL string   `json:"configurationUrl"`
	ClientID         string   `json:"clientId"`
	Secret           string   `json:"-"`
	SecretConfigured bool     `json:"secretConfigured"`
	Scopes           []string `json:"scopes"`
	Audiences        []string `json:"otherAudiences"`
	Dynamic          bool     `json:"dynamicRedirect"`
	RedirectURI      string   `json:"redirectUri"`
	Revision         string   `json:"revision"`
}

type ProviderLink struct {
	ID   string `json:"providerId"`
	Name string `json:"displayName"`
}

// Identity is the verified external principal. Local permissions never come from claims.
type Identity struct{ Issuer, Subject string }

// SignIn lives only in the short-lived server-side login store.
type SignIn struct {
	ProviderID, Revision, Nonce, Verifier, Issuer string
	Identity                                      *Identity
	ExpiresAt                                     time.Time
}

type LoginRequest struct {
	ProviderID, State, Binding, Code, Username string
	Client                                     Client
}

// LoginResult carries a session or the original deadline for choosing a local username.
type LoginResult struct {
	Tokens             *Tokens
	EnrollmentDeadline time.Time
}

type AuthorizationURL struct {
	URL     string `json:"url"`
	State   string `json:"state"`
	Binding string `json:"-"`
	MaxAge  int    `json:"-"`
}

func (p *Provider) Issuer() string {
	return strings.TrimSuffix(p.ConfigurationURL, DiscoveryPath)
}

func (p *Provider) Callback(origin string) string {
	return origin + "/oidc/callback/" + p.ID
}

func (p *Provider) Valid(origin string) bool {
	if !ValidProviderID(p.ID) || strings.TrimSpace(p.Name) == "" || strings.TrimSpace(p.ClientID) == "" || !strings.HasSuffix(p.ConfigurationURL, DiscoveryPath) {
		return false
	}

	return validIssuer(p.Issuer()) && slices.Contains(p.Scopes, "openid") && validValues(p.Scopes) && validValues(p.Audiences) && (p.Dynamic || p.RedirectURI == p.Callback(origin))
}

func validIssuer(raw string) bool {
	issuer, err := url.Parse(raw)

	return err == nil && issuer.Scheme == "https" && issuer.Hostname() != "" && issuer.User == nil && !strings.ContainsAny(raw, "?#") && !strings.HasSuffix(raw, "/")
}

func validValues(values []string) bool {
	for _, s := range values {
		if s == "" || strings.IndexFunc(s, unicode.IsSpace) >= 0 || strings.ContainsAny(s, ",\"\\") {
			return false
		}
	}

	return true
}

func ValidProviderID(s string) bool {
	const (
		maxID   = 64
		allowed = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-"
	)

	return s != "" && len(s) <= maxID && strings.Trim(s, allowed) == ""
}
