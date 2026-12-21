package request

import (
	"encoding/json"
	"time"
)

type Query struct {
	Page    int        `form:"page" validate:"min=0,max=1000000"`
	Size    int        `form:"size,default=20" validate:"min=1,max=500"`
	Keyword string     `form:"keyword" validate:"max=256"`
	Status  string     `form:"status" validate:"omitempty,oneof=ENABLED DISABLED"`
	Scope   string     `form:"scopeType" validate:"omitempty,oneof=PRIVILEGED ROLE"`
	Action  string     `form:"action" validate:"omitempty,oneof=HTTP_GET HTTP_PUT HTTP_POST HTTP_DELETE HTTP_PATCH"`
	Method  string     `form:"method" validate:"omitempty,oneof=LOGIN OIDC REFRESH_TOKEN"`
	From    *time.Time `form:"from"`
	To      *time.Time `form:"to"`
}

type IDs struct {
	IDs []int64 `json:"ids" validate:"required,min=1,max=500,dive,gt=0"`
}
type Switch struct {
	ID int64 `json:"organizationId" validate:"gt=0"`
}

type Organization struct {
	Logo        json.RawMessage `json:"logo" swaggertype:"string"`
	Code        string          `json:"code" validate:"max=64"`
	Name        string          `json:"name" validate:"required,max=128"`
	ParentID    json.RawMessage `json:"parentId" swaggertype:"integer"`
	Description json.RawMessage `json:"description" swaggertype:"string"`
	Status      string          `json:"status" validate:"omitempty,oneof=ENABLED DISABLED"`
}

type Status struct {
	Status string `json:"status" validate:"required,oneof=ENABLED DISABLED"`
}

type Role struct {
	Code           string  `json:"code" validate:"max=64"`
	Name           string  `json:"name" validate:"required,max=64"`
	Description    *string `json:"description" validate:"omitempty,max=512"`
	OrganizationID int64   `json:"organizationId" validate:"min=0"`
	Status         string  `json:"status" validate:"omitempty,oneof=ENABLED DISABLED"`
	PermissionIDs  []int64 `json:"permissionIds" validate:"max=500,dive,gt=0"`
}

type Profile struct {
	Avatar  json.RawMessage `json:"avatar" swaggertype:"string"`
	Email   *string         `json:"email" validate:"omitempty,email,max=256"`
	Alias   *string         `json:"alias" validate:"omitempty,max=128"`
	Profile *string         `json:"profile" validate:"omitempty,max=512"`
}

type Account struct {
	Profile
	Username string  `json:"username" validate:"max=64"`
	Password string  `json:"password" validate:"omitempty,min=8,max=72"`
	Status   string  `json:"status" validate:"omitempty,oneof=ENABLED DISABLED"`
	RoleIDs  []int64 `json:"roleIds" validate:"max=500,dive,gt=0"`
}
