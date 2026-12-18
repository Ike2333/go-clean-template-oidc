package response

import (
	"slices"

	"github.com/evrone/go-clean-template/internal/entity"
)

type Me struct {
	ID              int64                  `json:"id"`
	Username        string                 `json:"username"`
	Alias           *string                `json:"alias"`
	Profile         *string                `json:"profile"`
	Avatar          *string                `json:"avatar"`
	Email           *string                `json:"email"`
	DefaultPassword bool                   `json:"isDefaultPassword"`
	Super           bool                   `json:"superAdmin"`
	Privileged      bool                   `json:"privileged"`
	Global          []string               `json:"privilegedGrants"`
	Permissions     []string               `json:"permissions"`
	Current         *entity.Organization   `json:"currentOrganization"`
	Options         []*entity.Organization `json:"organizations"`
}

func NewMe(a *entity.Access) Me {
	u := a.Account

	return Me{ID: u.ID, Username: u.Username, Alias: u.Alias, Profile: u.Profile, Avatar: u.Avatar, Email: u.Email, DefaultPassword: u.DefaultPassword, Super: a.Super, Privileged: a.Privileged, Global: a.Global, Permissions: a.Permissions, Current: a.Current, Options: a.Options}
}

type TreeNode struct {
	*entity.Organization
	Children []*TreeNode `json:"children"`
}

func Tree(orgs []*entity.Organization) []*TreeNode {
	nodes := make(map[int64]*TreeNode)
	roots := make([]*TreeNode, 0)

	for _, o := range orgs {
		nodes[o.ID] = &TreeNode{Organization: o, Children: []*TreeNode{}}
	}

	for _, o := range orgs {
		node := nodes[o.ID]
		if o.ParentID != nil && nodes[*o.ParentID] != nil {
			parent := nodes[*o.ParentID]
			parent.Children = append(parent.Children, node)
		} else {
			roots = append(roots, node)
		}
	}

	return roots
}

type Role struct {
	*entity.Role
	Assigned      bool    `json:"assignedToCurrentUser"`
	PermissionIDs []int64 `json:"permissionIds,omitempty"`
}

type Account struct {
	*entity.Account
	RoleIDs       []int64                `json:"roleIds,omitempty"`
	Roles         []Role                 `json:"roles"`
	Organizations []*entity.Organization `json:"organizations"`
}

func NewAccount(a *entity.Access, user *entity.Account) Account {
	result := Account{Account: user, Roles: []Role{}, Organizations: []*entity.Organization{}}
	seen := map[int64]bool{}

	for _, id := range user.RoleIDs {
		role := a.Directory.Roles[id]
		if role == nil {
			continue
		}

		local := role.OrganizationID == a.Current.ID
		if local {
			result.Roles = append(result.Roles, Role{Role: role})
		}

		if (local || a.InGlobal()) && !seen[role.OrganizationID] {
			result.Organizations = append(result.Organizations, a.Organization(role.OrganizationID))
			seen[role.OrganizationID] = true
		}
	}

	return result
}

func Roles(a *entity.Access, q *entity.Query) entity.Page[Role] {
	roles := make([]Role, 0)

	for _, role := range a.Directory.Roles {
		if role.OrganizationID == a.Current.ID && q.Match(role.Status, role.Code+" "+role.Name) {
			roles = append(roles, Role{Role: role, Assigned: slices.Contains(a.Account.RoleIDs, role.ID)})
		}
	}

	slices.SortFunc(roles, func(x, y Role) int { return int(y.ID - x.ID) })
	start := min(len(roles), q.Page*q.Size)

	return entity.Page[Role]{Content: roles[start:min(start+q.Size, len(roles))], Info: q.Info(int64(len(roles)))}
}
