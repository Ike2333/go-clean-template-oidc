package request

import "time"

type History struct {
	Hours int `form:"hours,default=24" validate:"min=0"`
}
type Hotspots struct {
	Start time.Time `form:"bucketStart" validate:"required"`
}
