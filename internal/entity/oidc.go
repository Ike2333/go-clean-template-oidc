package entity

import (
	"net/netip"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"
)

const (
	OIDCLogin    = "login"
	OIDCConsent  = "consent"
	OIDCLogout   = "logout"
	_minSecret   = 6
	_maxSecret   = 72
	_maxRedirect = 2048
)

type OIDCClient struct {
	ID              string   `json:"clientId"`
	Redirects       []string `json:"redirectUris"`
	LogoutRedirects []string `json:"postLogoutRedirectUris,omitempty"`
	Secret          string   `json:"-"`
}

func ValidClientID(id string) bool {
	ok, err := regexp.MatchString("^[A-Za-z0-9_-][A-Za-z0-9._~-]{0,253}$", id)

	return err == nil && ok
}

func (c *OIDCClient) Valid(create, devMode bool) bool {
	if !ValidClientID(c.ID) || len(c.Redirects) == 0 {
		return false
	}

	if create || c.Secret != "" {
		if !validSecret(c.Secret) {
			return false
		}
	}

	return validCallbacks(c.Redirects, devMode) && validCallbacks(c.LogoutRedirects, devMode)
}

func validCallbacks(uris []string, devMode bool) bool {
	seen := make(map[string]bool)
	for _, raw := range uris {
		if seen[raw] || !validCallback(raw, devMode) {
			return false
		}

		seen[raw] = true
	}

	return true
}

func validSecret(secret string) bool {
	return strings.TrimSpace(secret) != "" && utf8.RuneCountInString(secret) >= _minSecret && len(secret) <= _maxSecret
}

func validCallback(raw string, devMode bool) bool {
	u, err := url.Parse(raw)
	if err != nil || len(raw) > _maxRedirect || strings.ContainsAny(raw, "*#\\ \t\n\r") || u.User != nil || u.Hostname() == "" || strings.HasSuffix(u.Host, ":") {
		return false
	}

	return validTarget(u, devMode)
}

func validTarget(u *url.URL, devMode bool) bool {
	if u.Port() != "" {
		port, e := strconv.ParseUint(u.Port(), 10, 16)
		if e != nil || port == 0 {
			return false
		}
	}

	return u.Scheme == "https" || (u.Scheme == "http" && (devMode || localCallbackHost(u.Hostname())))
}

func localCallbackHost(host string) bool {
	if host == "localhost" || strings.HasSuffix(host, ".localhost") {
		return true
	}

	ip, err := netip.ParseAddr(host)

	return err == nil && ip.IsLoopback()
}

type OIDCPage struct {
	Issuer  string       `json:"issuer"`
	DevMode bool         `json:"devMode"`
	Clients []OIDCClient `json:"clients"`
	Next    *string      `json:"nextPageToken"`
}

// Interaction carries the authenticated platform identity separately from the Hydra challenge.
type Interaction struct {
	Stage, Challenge, Password, Token string
	Access                            *Access
	Allow                             *bool
	Remember                          bool
}

type InteractionResult struct {
	RedirectTo       string   `json:"redirectTo,omitempty"`
	ClientName       string   `json:"clientName,omitempty"`
	Scopes           []string `json:"scopes"`
	PasswordRequired bool     `json:"passwordRequired"`
	Session          string   `json:"-"`
}

type Authorization struct {
	ClientID, ClientName, Subject, Session, URL string
	Skip, SkipConsent                           bool
	Scopes, Audiences                           []string
}

type Decision struct {
	Stage, Challenge, Reject, Subject string
	Remember                          bool
	Lifetime                          int
	Scopes                            []string
	Claims                            map[string]any
}
