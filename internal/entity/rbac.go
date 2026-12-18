package entity

const (
	AdminUsername = "admin"
	AdminRole     = "role_admin"
	GlobalCode    = "global"

	RoleScope       = "ROLE"
	PrivilegedScope = "PRIVILEGED"
)

type Endpoint struct {
	Action string `json:"action"`
	Path   string `json:"path"`
}

type Permission struct {
	ID        int64      `json:"id"`
	Code      string     `json:"code"`
	Name      string     `json:"name"`
	Scope     string     `json:"scopeType"`
	Endpoints []Endpoint `json:"endpoints"`
}
