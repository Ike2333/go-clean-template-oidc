package model

import "time"

// Task is the GORM persistence model for the tasks table.
type Task struct {
	ID          string    `gorm:"type:uuid;primaryKey"`
	UserID      string    `gorm:"type:uuid;not null;index:idx_tasks_user_id;index:idx_tasks_user_status,priority:1"`
	User        *User     `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE;"`
	Title       string    `gorm:"type:varchar(255);not null"`
	Description string    `gorm:"type:text;default:''"`
	Status      string    `gorm:"type:varchar(20);not null;default:'todo';index:idx_tasks_user_status,priority:2"`
	CreatedAt   time.Time `gorm:"type:timestamp;not null;default:now()"`
	UpdatedAt   time.Time `gorm:"type:timestamp;not null;default:now()"`
}
