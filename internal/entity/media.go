package entity

import "time"

const MaxImageSize = 1 << 20

// Upload is scoped to a personal avatar (organization zero) or an organization logo.
type Upload struct {
	Key, Token, Digest    string
	Owner, OrganizationID int64
	Size                  int
	ExpiresAt             time.Time
}
