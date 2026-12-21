package entity

import "time"

// User -.
type User struct {
	Identity     *Identity `json:"-"`
	Disabled     bool      `json:"-"`
	ID           int64     `json:"id,string" swaggertype:"string" example:"123"`
	Username     string    `json:"username"    example:"johndoe"`
	Email        string    `json:"email"       example:"john@example.com"`
	PasswordHash string    `json:"-"`
	CreatedAt    time.Time `json:"created_at"  example:"2026-01-01T00:00:00Z"`
	UpdatedAt    time.Time `json:"updated_at"  example:"2026-01-01T00:00:00Z"`
} // @name entity.User

type Login struct {
	Username, Email string
	LoginChallenge  string `json:"-"`
	Password        string `json:"-"`
	Client          Client
}

type Client struct {
	IP    string
	Agent string
}

type Grant struct {
	Client    Client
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

type LoginLog struct {
	ID       int64     `json:"id"`
	UserID   int64     `json:"userId"`
	Username string    `json:"username"`
	Method   string    `json:"loginMethod"`
	At       time.Time `json:"loginAt"`
	IP       string    `json:"ip"`
	Agent    string    `json:"userAgent"`
}
