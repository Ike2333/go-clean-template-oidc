package model

import "time"

// Task is the GORM persistence model for the tasks table.
type Task struct {
	ID          string    `gorm:"type:uuid;primaryKey"`
	UserID      int64     `gorm:"not null;index:idx_tasks_user_id;index:idx_tasks_user_status,priority:1"`
	User        *SysUser  `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE;"`
	Title       string    `gorm:"type:varchar(255);not null"`
	Description string    `gorm:"type:text;default:''"`
	Status      string    `gorm:"type:varchar(20);not null;default:'todo';index:idx_tasks_user_status,priority:2"`
	CreatedAt   time.Time `gorm:"type:timestamp;not null;default:now()"`
	UpdatedAt   time.Time `gorm:"type:timestamp;not null;default:now()"`
}
