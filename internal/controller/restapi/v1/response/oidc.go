package response

import "github.com/evrone/go-clean-template/internal/entity"

type SavedClient struct {
	entity.OIDCClient
	ClientSecret string `json:"clientSecret,omitempty"`
}
