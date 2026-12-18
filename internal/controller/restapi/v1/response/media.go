package response

import "time"

type Upload struct {
	UploadURL   string            `json:"uploadUrl"`
	Method      string            `json:"method"`
	ContentType string            `json:"contentType"`
	Headers     map[string]string `json:"headers"`
	ObjectKey   string            `json:"objectKey"`
	ExpiresAt   time.Time         `json:"expiresAt"`
}
