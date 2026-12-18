package model

import "time"

type Media struct {
	Key            string    `gorm:"primaryKey;size:36"`
	Owner          int64     `gorm:"index;not null"`
	OrganizationID int64     `gorm:"index;not null"`
	Digest         string    `gorm:"size:64;not null"`
	Size           int       `gorm:"not null"`
	ExpiresAt      time.Time `gorm:"index;not null"`
	Data           []byte
	Confirmed      bool `gorm:"not null"`
}
