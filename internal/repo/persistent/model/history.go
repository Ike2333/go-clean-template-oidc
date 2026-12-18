package model

import "time"

// History is the GORM persistence model for the history table.
type History struct {
	ID          int32     `gorm:"type:serial;primaryKey;autoIncrement"`
	UserID      string    `gorm:"type:uuid;not null;index:idx_history_user_id"`
	User        *User     `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE;"`
	Source      string    `gorm:"type:varchar(255)"`
	Destination string    `gorm:"type:varchar(255)"`
	Original    string    `gorm:"type:varchar(255)"`
	Translation string    `gorm:"type:varchar(255)"`
	CreatedAt   time.Time `gorm:"type:timestamp;not null;default:now()"`
}

// TableName overrides GORM's default pluralized table name.
func (History) TableName() string {
	return "history"
}
