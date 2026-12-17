package model

import "time"

// User is the GORM persistence model for the users table.
type User struct {
	ID           string    `gorm:"type:uuid;primaryKey"`
	Username     string    `gorm:"type:varchar(255);not null;unique"`
	Email        string    `gorm:"type:varchar(255);not null;unique"`
	PasswordHash string    `gorm:"type:varchar(255);not null"`
	CreatedAt    time.Time `gorm:"type:timestamp;not null;default:now()"`
	UpdatedAt    time.Time `gorm:"type:timestamp;not null;default:now()"`
}
