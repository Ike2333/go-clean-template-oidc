package entity

import "time"

// User -.
type User struct {
	ID           int64     `json:"id,string" swaggertype:"string" example:"123"`
	Username     string    `json:"username"    example:"johndoe"`
	Email        string    `json:"email"       example:"john@example.com"`
	PasswordHash string    `json:"-"`
	CreatedAt    time.Time `json:"created_at"  example:"2026-01-01T00:00:00Z"`
	UpdatedAt    time.Time `json:"updated_at"  example:"2026-01-01T00:00:00Z"`
} // @name entity.User

type Grant struct {
	ID        string
	Digest    string
	UserID    int64
	ExpiresAt time.Time
	Deadline  time.Time
}

type Tokens struct {
	Access    string
	Refresh   string `json:"-"`
	ExpiresIn int64
	MaxAge    int
}
