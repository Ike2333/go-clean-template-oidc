package entity

import (
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

type MediaScene string

const (
	Avatar MediaScene = "me/avatar"
	Logo   MediaScene = "organization/avatar"
	JPEG              = "image/jpeg"
)

type MediaObject struct {
	Scene    MediaScene
	TargetID int64
	Key      string
	Size     int64
}

func (m *MediaObject) NewKey(uploader int64) string {
	return string(m.Scene) + "/" + strconv.FormatInt(uploader, 10) + "/" + uuid.NewString() + ".jpg"
}

// The path identifies the uploader. For a logo the organization being
// modified is a distinct target, kept in the pending upload record.
func (m *MediaObject) ValidKey(uploader int64) bool {
	if m.TargetID <= 0 || (m.Scene != Avatar && m.Scene != Logo) {
		return false
	}

	path, ok := strings.CutPrefix(m.Key, string(m.Scene)+"/")
	if !ok {
		return false
	}

	raw, file, ok := strings.Cut(path, "/")
	if !ok {
		return false
	}

	return m.validFile(raw, file, uploader)
}

func (m *MediaObject) validFile(raw, file string, uploader int64) bool {
	id, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || id <= 0 || strconv.FormatInt(id, 10) != raw {
		return false
	}

	if (uploader != 0 && uploader != id) || (m.Scene == Avatar && m.TargetID != id) {
		return false
	}

	parsed, err := uuid.Parse(strings.TrimSuffix(file, ".jpg"))

	return err == nil && parsed.String()+".jpg" == file
}

type Upload struct {
	Key, URL  string
	Headers   map[string]string
	ExpiresAt time.Time
}
