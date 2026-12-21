package integration_test

import (
	"encoding/json"
	"net/http"
	"os"
	"testing"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo/persistent/federation"
	"github.com/evrone/go-clean-template/internal/repo/persistent/user"
	"github.com/evrone/go-clean-template/pkg/postgres"
	"github.com/stretchr/testify/require"
)

func TestLiveProviders(t *testing.T) {
	pg, err := postgres.New(os.Getenv("PG_URL"))
	require.NoError(t, err)

	defer pg.Close()

	store, err := federation.New(pg, "fixture")
	require.NoError(t, err)
	ctx := t.Context()
	p := &entity.Provider{ID: "fixture", Name: "Test", ConfigurationURL: "https://login.example" + entity.DiscoveryPath, Enabled: true, ClientID: "test", Secret: "private", Scopes: []string{"openid"}, Audiences: []string{}, Dynamic: true}
	require.NoError(t, store.Save(ctx, p, true))
	require.ErrorIs(t, store.Save(ctx, p, true), entity.ErrConflict)
	require.Equal(t, []map[string]string{{"providerId": "fixture", "displayName": "Test"}}, publicLinks(t))

	rows, err := store.List(ctx)
	require.NoError(t, err)
	require.Len(t, rows, 1)
	require.Empty(t, rows[0].Secret)
	rows[0].Enabled = false
	require.NoError(t, store.Save(ctx, &rows[0], false))
	require.Empty(t, publicLinks(t))
	require.ErrorIs(t, store.Save(ctx, &rows[0], false), entity.ErrConflict)
	updated, err := store.Find(ctx, p.ID)
	require.NoError(t, err)
	require.Equal(t, p.Secret, updated.Secret)
	require.NoError(t, store.Delete(ctx, p.ID))
	sessionRequest(t, "providers/fixture/start", "", "", http.StatusNotFound)
	sessionRequest(t, "providers/fixture/complete", `{"state":"3cd78340-3a12-49f1-a1e8-aa70feb60834","username":"stolen"}`, "", http.StatusUnauthorized)
}

func publicLinks(t *testing.T) []map[string]string {
	t.Helper()
	resp, err := doWebRequestWithTimeout(t.Context(), http.MethodGet, basePathV1+"/auth/providers", http.NoBody)
	require.NoError(t, err)

	defer resp.Body.Close()

	require.Equal(t, http.StatusOK, resp.StatusCode)
	require.Equal(t, "no-store", resp.Header.Get("Cache-Control"))

	var links []map[string]string
	require.NoError(t, json.NewDecoder(resp.Body).Decode(&links))

	return links
}

func TestIdentityRegistrationRollback(t *testing.T) {
	pg, err := postgres.New(os.Getenv("PG_URL"))
	require.NoError(t, err)

	defer pg.Close()

	users := user.New(pg)
	ctx := t.Context()
	now := time.Now()
	row := entity.User{Username: "external_one", Identity: &entity.Identity{Issuer: "https://issuer.example", Subject: "account"}, CreatedAt: now, UpdatedAt: now}
	require.NoError(t, users.Store(ctx, &row))
	second := row
	second.Username = "external_two"
	require.ErrorIs(t, users.Store(ctx, &second), entity.ErrInvalidCredentials)
	exists, err := users.UsernameExists(ctx, second.Username)
	require.NoError(t, err)
	require.False(t, exists)

	third := row
	third.Identity = &entity.Identity{Issuer: "https://other.example", Subject: "account"}
	require.ErrorIs(t, users.Store(ctx, &third), entity.ErrUserAlreadyExists)
	_, err = users.GetByIdentity(ctx, third.Identity)
	require.ErrorIs(t, err, entity.ErrUserNotFound)
	bound, err := users.GetByIdentity(ctx, row.Identity)
	require.NoError(t, err)
	require.Equal(t, row.ID, bound.ID)
}
