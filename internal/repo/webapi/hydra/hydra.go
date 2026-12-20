// Package hydra speaks only to Hydra's private administrative API.
package hydra

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
)

const (
	_timeout    = 5 * time.Second
	_limit      = 4 << 20
	_clients    = "/admin/clients"
	_sessions   = "/admin/oauth2/auth/sessions/"
	_authMethod = "client_secret_post"
)

type Client struct {
	base string
	http *http.Client
}

func New(base string) repo.Hydra {
	return newTraced(&Client{base: strings.TrimRight(base, "/"), http: &http.Client{
		Timeout: _timeout, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}})
}

func (c *Client) call(ctx context.Context, method, path string, body, out any) (http.Header, error) {
	var data bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&data).Encode(body); err != nil {
			return nil, fmt.Errorf("hydra - encode: %w", err)
		}
	}

	req, err := http.NewRequestWithContext(ctx, method, c.base+path, &data)
	if err != nil {
		return nil, entity.ErrOIDCUnavailable
	}

	req.Header.Set("Content-Type", "application/json")

	if method == http.MethodPatch {
		req.Header.Set("Content-Type", "application/json-patch+json")
	}

	res, err := c.http.Do(req)
	if err != nil {
		// url.Error includes the full challenge. Keep it out of logs and traces.
		return nil, entity.ErrOIDCUnavailable
	}
	defer res.Body.Close()

	if err := checkStatus(res.StatusCode); err != nil {
		return nil, err
	}

	if out != nil && json.NewDecoder(io.LimitReader(res.Body, _limit)).Decode(out) != nil {
		return nil, entity.ErrOIDCUnavailable
	}

	return res.Header, nil
}

func checkStatus(status int) error {
	switch {
	case status >= http.StatusOK && status < http.StatusMultipleChoices:
		return nil
	case status == http.StatusNotFound:
		return entity.ErrNotFound
	case status == http.StatusConflict:
		return entity.ErrConflict
	case status >= http.StatusBadRequest && status < http.StatusInternalServerError:
		return entity.ErrInvalidInput
	default:
		return fmt.Errorf("hydra - status %d: %w", status, entity.ErrOIDCUnavailable)
	}
}

type registration struct {
	ID              string   `json:"client_id"`
	Name            string   `json:"client_name"`
	Redirects       []string `json:"redirect_uris"`
	LogoutRedirects []string `json:"post_logout_redirect_uris"`
	SkipConsent     bool     `json:"skip_consent"`
}

func (r *registration) client() entity.OIDCClient {
	return entity.OIDCClient{ID: r.ID, Redirects: r.Redirects, LogoutRedirects: r.LogoutRedirects}
}

func (c *Client) Clients(ctx context.Context, token string) (*entity.OIDCPage, error) {
	path := _clients + "?page_size=20"
	if token != "" {
		path += "&page_token=" + url.QueryEscape(token)
	}

	var list []registration

	headers, err := c.call(ctx, http.MethodGet, path, nil, &list)
	if err != nil {
		return nil, err
	}

	page := &entity.OIDCPage{Clients: make([]entity.OIDCClient, len(list))}
	for i := range list {
		page.Clients[i] = list[i].client()
	}

	page.Next, err = nextToken(headers.Values("Link"))

	return page, err
}

// Parse just the opaque cursor. Never send administrative requests to a Link URL.
func nextToken(headers []string) (*string, error) {
	for link := range strings.SplitSeq(strings.Join(headers, ","), ",") {
		raw, rel, ok := strings.Cut(link, ">;")
		if !ok || !strings.Contains(rel, `rel="next"`) {
			continue
		}

		u, err := url.Parse(strings.TrimPrefix(strings.TrimSpace(raw), "<"))
		if err != nil {
			return nil, entity.ErrOIDCUnavailable
		}

		if next := u.Query().Get("page_token"); next != "" {
			return &next, nil
		}
	}

	return nil, nil
}

func clientPath(id string) string { return _clients + "/" + url.PathEscape(id) }

func (c *Client) Client(ctx context.Context, id string) (*entity.OIDCClient, error) {
	var row registration
	if _, err := c.call(ctx, http.MethodGet, clientPath(id), nil, &row); err != nil {
		return nil, err
	}

	result := row.client()

	return &result, nil
}

func (c *Client) SaveClient(ctx context.Context, client *entity.OIDCClient, create bool) (*entity.OIDCClient, error) {
	method, path, body := http.MethodPatch, clientPath(client.ID), any(clientPatch(client))
	if create {
		method, path = http.MethodPost, _clients
		body = map[string]any{
			"client_id": client.ID, "client_secret": client.Secret, "redirect_uris": client.Redirects,
			"post_logout_redirect_uris": append([]string{}, client.LogoutRedirects...),
			"scope":                     "openid profile email groups", "response_types": []string{"code"},
			"grant_types": []string{"authorization_code"}, "skip_consent": false, "token_endpoint_auth_method": _authMethod,
		}
	}

	var row registration
	if _, err := c.call(ctx, method, path, body, &row); err != nil {
		return nil, err
	}

	result := row.client()
	result.Secret = client.Secret

	return &result, nil
}

func clientPatch(client *entity.OIDCClient) []map[string]any {
	patch := []map[string]any{
		{"op": "add", "path": "/redirect_uris", "value": client.Redirects},
		{"op": "add", "path": "/token_endpoint_auth_method", "value": _authMethod},
	}
	if client.LogoutRedirects != nil {
		patch = append(patch, map[string]any{"op": "add", "path": "/post_logout_redirect_uris", "value": client.LogoutRedirects})
	}

	if client.Secret != "" {
		patch = append(patch, map[string]any{"op": "add", "path": "/client_secret", "value": client.Secret})
	}

	return patch
}

func (c *Client) DeleteClient(ctx context.Context, id string) error {
	_, err := c.call(ctx, http.MethodDelete, clientPath(id), nil, nil)

	return err
}

type interaction struct {
	Client     registration `json:"client"`
	Subject    string       `json:"subject"`
	Skip       bool         `json:"skip"`
	Session    string       `json:"session_id"`
	RequestURL string       `json:"request_url"`
	Scopes     []string     `json:"requested_scope"`
	Audiences  []string     `json:"requested_access_token_audience"`
}

func requestPath(stage, action, challenge string) string {
	return "/admin/oauth2/auth/requests/" + stage + action + "?" + stage + "_challenge=" + url.QueryEscape(challenge)
}

func (c *Client) Authorization(ctx context.Context, stage, challenge string) (*entity.Authorization, error) {
	var row interaction
	if _, err := c.call(ctx, http.MethodGet, requestPath(stage, "", challenge), nil, &row); err != nil {
		return nil, err
	}

	name := row.Client.Name
	if strings.TrimSpace(name) == "" {
		name = row.Client.ID
	}

	return &entity.Authorization{
		ClientID: row.Client.ID, ClientName: name, Subject: row.Subject, Session: row.Session, URL: row.RequestURL,
		Skip: row.Skip, SkipConsent: row.Client.SkipConsent, Scopes: row.Scopes, Audiences: row.Audiences,
	}, nil
}

func (c *Client) Decide(ctx context.Context, d *entity.Decision) (string, error) {
	var res struct {
		Redirect string `json:"redirect_to"`
	}

	action := "/accept"
	if d.Reject != "" {
		action = "/reject"
	}

	path := requestPath(d.Stage, action, d.Challenge)
	if d.Stage == entity.OIDCLogout && d.Reject != "" {
		_, err := c.call(ctx, http.MethodPut, path, nil, nil)

		return "", err
	}

	_, err := c.call(ctx, http.MethodPut, path, decisionBody(d), &res)

	return res.Redirect, err
}

func decisionBody(d *entity.Decision) any {
	if d.Stage == entity.OIDCLogout {
		return nil
	}

	if d.Reject != "" {
		return map[string]string{"error": d.Reject}
	}

	body := map[string]any{"remember": d.Remember, "remember_for": d.Lifetime}
	if d.Stage == entity.OIDCLogin {
		body["subject"] = d.Subject
	} else {
		body["grant_scope"] = d.Scopes
		body["session"] = map[string]any{"id_token": d.Claims}
	}

	return body
}

func (c *Client) Revoke(ctx context.Context, sid, subject string) error {
	if subject != "" {
		query := "?subject=" + url.QueryEscape(subject)

		return errors.Join(c.revoke(ctx, "login"+query), c.revoke(ctx, "consent"+query+"&all=true"))
	}

	if sid == "" {
		return nil
	}

	return c.revoke(ctx, "login?sid="+url.QueryEscape(sid))
}

func (c *Client) revoke(ctx context.Context, path string) error {
	_, err := c.call(ctx, http.MethodDelete, _sessions+path, nil, nil)
	if errors.Is(err, entity.ErrNotFound) {
		return nil
	}

	return err
}
