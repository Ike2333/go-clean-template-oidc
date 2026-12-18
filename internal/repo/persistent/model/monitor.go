package model

import "time"

type VisitorHour struct {
	HourStart     time.Time `gorm:"primaryKey"`
	Visits        int64
	TotalVisitors int64
	MergedAt      time.Time `gorm:"autoCreateTime"`
}

func (VisitorHour) TableName() string { return "monitor_visitor_hour" }
