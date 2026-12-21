// Package federation stores the platform's external OpenID Connect providers.
package federation

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/sha256"
	"errors"
	"fmt"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/repo/persistent/model"
	"github.com/evrone/go-clean-template/pkg/postgres"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Repo struct {
	*postgres.Postgres
	secrets cipher.AEAD
}

func New(pg *postgres.Postgres, key string) (repo.ProviderRepo, error) {
	material := sha256.Sum256([]byte("oidc-provider-secret/v1\x00" + key))

	block, err := aes.NewCipher(material[:])
	if err != nil {
		return nil, fmt.Errorf("ProviderRepo - cipher: %w", err)
	}

	secrets, err := cipher.NewGCMWithRandomNonce(block)
	if err != nil {
		return nil, fmt.Errorf("ProviderRepo - GCM: %w", err)
	}

	return newTraced(&Repo{pg, secrets}), nil
}

func provider(row *model.Provider) *entity.Provider {
	return &entity.Provider{
		ID:               row.ID,
		Name:             row.Name,
		Enabled:          row.Enabled,
		ConfigurationURL: row.ConfigurationURL,
		ClientID:         row.ClientID,
		SecretConfigured: true,
		Scopes:           row.Scopes,
		Audiences:        row.Audiences,
		Dynamic:          row.Dynamic,
		RedirectURI:      row.RedirectURI,
		Revision:         row.Revision,
	}
}

func (r *Repo) List(ctx context.Context) ([]entity.Provider, error) {
	rows, err := gorm.G[model.Provider](r.DB).Omit("secret").Order("id").Find(ctx)
	if err != nil {
		return nil, fmt.Errorf("ProviderRepo - List: %w", err)
	}

	result := make([]entity.Provider, 0, len(rows))
	for i := range rows {
		result = append(result, *provider(&rows[i]))
	}

	return result, nil
}

// Bind each ciphertext to the client and discovery endpoint that may receive it.
func associated(p *entity.Provider) []byte {
	return []byte(p.ID + "\x00" + p.ConfigurationURL + "\x00" + p.ClientID)
}

func (r *Repo) Find(ctx context.Context, id string) (*entity.Provider, error) {
	row, err := gorm.G[model.Provider](r.DB).Where("id = ?", id).First(ctx)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, entity.ErrNotFound
	}

	if err != nil {
		return nil, fmt.Errorf("ProviderRepo - Find: %w", err)
	}

	p := provider(&row)

	secret, err := r.secrets.Open(nil, nil, row.Secret, associated(p))
	if err != nil {
		return nil, fmt.Errorf("ProviderRepo - decrypt: %w", err)
	}

	p.Secret = string(secret)

	return p, nil
}

func (r *Repo) Save(ctx context.Context, p *entity.Provider, create bool) error {
	row := model.Provider{
		ID:               p.ID,
		Name:             p.Name,
		Enabled:          p.Enabled,
		ConfigurationURL: p.ConfigurationURL,
		ClientID:         p.ClientID,
		Scopes:           p.Scopes,
		Audiences:        p.Audiences,
		Dynamic:          p.Dynamic,
		RedirectURI:      p.RedirectURI,
		Revision:         uuid.NewString(),
	}
	if p.Secret != "" {
		row.Secret = r.secrets.Seal(nil, nil, []byte(p.Secret), associated(p)) //nolint:gosec // G407: NewGCMWithRandomNonce generates and prepends its own nonce.
	}

	if create {
		err := gorm.G[model.Provider](r.DB).Create(ctx, &row)
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			return entity.ErrConflict
		}

		return err
	}

	query := r.DB.WithContext(ctx).Model(&model.Provider{}).Where("id = ? AND revision = ?", p.ID, p.Revision).Select("*")
	if p.Secret == "" {
		query = query.Where("configuration_url = ? AND client_id = ?", p.ConfigurationURL, p.ClientID).Omit("secret")
	}

	result := query.Updates(&row)
	if result.Error != nil {
		return fmt.Errorf("ProviderRepo - Save: %w", result.Error)
	}

	if result.RowsAffected == 0 {
		return entity.ErrConflict
	}

	return nil
}

func (r *Repo) Delete(ctx context.Context, id string) error {
	count, err := gorm.G[model.Provider](r.DB).Where("id = ?", id).Delete(ctx)
	if err != nil {
		return fmt.Errorf("ProviderRepo - Delete: %w", err)
	}

	if count == 0 {
		return entity.ErrNotFound
	}

	return nil
}
