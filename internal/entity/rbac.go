package entity

import (
	"slices"
	"strings"
	"time"
)

const (
	TaskAdd         = "task:add"
	TaskList        = "task:list"
	TaskDetail      = "task:detail"
	TaskModify      = "task:modify"
	TaskTransition  = "task:transition"
	TaskRemove      = "task:remove"
	Translate       = "translation:translate"
	TranslationList = "translation:history"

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

const (
	Enabled    = "ENABLED"
	Disabled   = "DISABLED"
	OrgQuery   = "organization:query"
	OrgAdd     = "organization:add"
	OrgModify  = "organization:modify"
	OrgRemove  = "organization:remove"
	RoleRemove = "role:remove"
	UserRemove = "user:remove"
	LogRemove  = "login-log:remove"
)

type Organization struct {
	ID          int64     `json:"id"`
	Code        string    `json:"code"`
	Name        string    `json:"name"`
	ParentID    *int64    `json:"parentId"`
	Logo        *string   `json:"logo"`
	Description *string   `json:"description"`
	Status      string    `json:"status"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

type OrganizationChange struct {
	Organization
	Move, ChangeDescription, ChangeStatus, ClearLogo bool
}

type Role struct {
	ID               int64     `json:"id"`
	Name             string    `json:"name"`
	Code             string    `json:"code"`
	Description      *string   `json:"description"`
	Status           string    `json:"status"`
	DisabledByOrg    bool      `json:"disabledByOrg"`
	OrganizationID   int64     `json:"organizationId"`
	OrganizationName string    `json:"organizationName"`
	Privileged       bool      `json:"privileged"`
	PermissionIDs    []int64   `json:"permissionIds"`
	CreatedAt        time.Time `json:"createdAt"`
	UpdatedAt        time.Time `json:"updatedAt"`
}

type Account struct {
	ID              int64     `json:"id"`
	Username        string    `json:"username"`
	Alias           *string   `json:"alias"`
	Profile         *string   `json:"profile"`
	Email           *string   `json:"email"`
	Avatar          *string   `json:"avatar"`
	Status          string    `json:"status"`
	DefaultPassword bool      `json:"defaultPassword"`
	CreatedAt       time.Time `json:"createdAt"`
	UpdatedAt       time.Time `json:"updatedAt"`
	RoleIDs         []int64   `json:"roleIds"`
}

type AccountChange struct {
	ClearAvatar bool
	Account
	Password string `json:"-"`
}

type Directory struct {
	Organizations []*Organization
	Roles         map[int64]*Role
	Permissions   map[string]int64
}

type Actor struct {
	ID, OrganizationID int64
	Permission         string
	Personal           bool
}

type Access struct {
	Actor               Actor
	Account             *Account
	Current             *Organization
	Options             []*Organization
	Directory           *Directory
	Catalog             []Permission
	Permissions, Global []string
	Super, Privileged   bool
}

func (a *Access) InGlobal() bool { return a.Current != nil && a.Current.Code == GlobalCode }
func (a *Access) CanEnroll() bool {
	return a.Privileged && !a.InGlobal() && (a.Super || slices.Contains(a.Global, "user:query") && slices.Contains(a.Global, "user:modify"))
}

func (a *Access) Organization(id int64) *Organization {
	for _, org := range a.Directory.Organizations {
		if org.ID == id {
			return org
		}
	}

	return nil
}

func (a *Access) InSubtree(id, root int64) bool {
	for range a.Directory.Organizations {
		if id == root {
			return true
		}

		org := a.Organization(id)
		if org == nil || org.ParentID == nil {
			return false
		}

		id = *org.ParentID
	}

	return false
}

func (a *Access) Manage(id int64) bool {
	return slices.Contains(a.Global, a.Actor.Permission) || a.InSubtree(id, a.Current.ID)
}

type Query struct {
	Page, Size                             int
	Keyword, Status, Action, Scope, Method string
	From, To                               *time.Time
	OrganizationID                         int64
	Unassigned, Enroll                     bool
}

func (q *Query) Match(status, text string) bool {
	return (q.Status == "" || status == q.Status) && strings.Contains(strings.ToLower(text), strings.ToLower(q.Keyword))
}

type Page[T any] struct {
	Content []T      `json:"content"`
	Info    PageInfo `json:"page"`
}
type PageInfo struct {
	Number int   `json:"number"`
	Size   int   `json:"size"`
	Total  int64 `json:"totalElements"`
	Pages  int64 `json:"totalPages"`
}

func (q *Query) Info(total int64) PageInfo {
	return PageInfo{Number: q.Page, Size: q.Size, Total: total, Pages: (total + int64(q.Size) - 1) / int64(q.Size)}
}

func (a *Access) VisibleOrganizations(q *Query) []*Organization {
	result := make([]*Organization, 0)

	for _, org := range a.Directory.Organizations {
		if !a.InGlobal() && org.Code == GlobalCode {
			continue
		}

		if a.Manage(org.ID) && q.Match(org.Status, org.Name+" "+org.Code) {
			result = append(result, org)
		}
	}

	return result
}

func (a *Access) PermissionOptions(q *Query, owned bool) []Permission {
	result := make([]Permission, 0)

	for _, p := range a.Catalog {
		if p.Scope == PrivilegedScope && !a.InGlobal() {
			continue
		}

		if owned && !slices.Contains(a.Permissions, p.Code) {
			continue
		}

		if q.Scope != "" && p.Scope != q.Scope {
			continue
		}

		if matches(q, &p) {
			result = append(result, p)
		}
	}

	return result
}

func matches(q *Query, p *Permission) bool {
	for _, ep := range p.Endpoints {
		if (q.Action == "" || ep.Action == q.Action) && q.Match("", p.Name+" "+p.Code+" "+ep.Path) {
			return true
		}
	}

	return false
}
