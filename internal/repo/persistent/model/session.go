package model

import "time"

// Session keeps spent refresh digests until their family's absolute deadline.
type Session struct {
	ID        string   `gorm:"primaryKey;size:36"`
	Family    string   `gorm:"size:36;not null;index"`
	UserID    int64    `gorm:"not null;index"`
	User      *SysUser `gorm:"foreignKey:UserID;constraint:OnDelete:CASCADE"`
	Digest    string   `gorm:"size:64;uniqueIndex;not null"`
	Spent     bool
	ExpiresAt time.Time
	Deadline  time.Time `gorm:"index"`
}
