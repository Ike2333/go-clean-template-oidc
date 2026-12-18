package model

import "time"

// EnableStatus is shared by organizations, roles and system users.
type EnableStatus string

const (
	StatusEnabled  EnableStatus = "ENABLED"
	StatusDisabled EnableStatus = "DISABLED"
)

// APIPermission stores only the immutable code of an API permission.
type APIPermission struct {
	ID   int64  `gorm:"primaryKey;autoIncrement"`
	Code string `gorm:"size:128;not null;uniqueIndex:uk_permission_code;<-:create"`
}

func (APIPermission) TableName() string {
	return "api_permission"
}

// SysOrganization defines a role's scope. Root organizations have no parent.
type SysOrganization struct {
	ID          int64            `gorm:"primaryKey;autoIncrement"`
	Version     int64            `gorm:"not null;default:0"`
	Code        string           `gorm:"size:64;not null;uniqueIndex:uk_organization_code;<-:create"`
	Name        string           `gorm:"size:128;not null"`
	Logo        *string          `gorm:"size:81"`
	Description *string          `gorm:"size:512"`
	Status      EnableStatus     `gorm:"size:16;not null;default:ENABLED;index:idx_organization_status;check:status IN ('ENABLED','DISABLED')"`
	ParentID    *int64           `gorm:"index:idx_organization_parent"`
	Parent      *SysOrganization `gorm:"foreignKey:ParentID;constraint:fk_organization_parent,OnDelete:RESTRICT"`
	CreatedAt   time.Time        `gorm:"not null;default:now();<-:create"`
	UpdatedAt   time.Time        `gorm:"not null;default:now()"`
}

func (SysOrganization) TableName() string {
	return "sys_organization"
}

// SysRole belongs to one fixed organization. DisabledByOrg distinguishes
// roles suspended with their organization from manually disabled roles.
type SysRole struct {
	ID             int64            `gorm:"primaryKey;autoIncrement"`
	Version        int64            `gorm:"not null;default:0"`
	Name           string           `gorm:"size:64;not null"`
	Code           string           `gorm:"size:129;not null;uniqueIndex:uk_role_code;<-:create"`
	Description    *string          `gorm:"size:512;default:''"`
	Status         EnableStatus     `gorm:"size:16;not null;default:ENABLED;index:idx_roles_status;check:status IN ('ENABLED','DISABLED')"`
	DisabledByOrg  bool             `gorm:"not null;default:false"`
	OrganizationID int64            `gorm:"not null;index:idx_roles_organization;<-:create"`
	Organization   *SysOrganization `gorm:"foreignKey:OrganizationID;constraint:fk_role_organization,OnDelete:RESTRICT;<-:create"`
	CreatedAt      time.Time        `gorm:"not null;default:now();<-:create"`
	UpdatedAt      time.Time        `gorm:"not null;default:now()"`
	Permissions    []APIPermission  `gorm:"many2many:role_permissions;joinForeignKey:RoleID;joinReferences:PermissionID;constraint:OnDelete:RESTRICT"`
}

func (SysRole) TableName() string {
	return "sys_role"
}

// SysUser gains access to organizations through the roles assigned to it.
type SysUser struct {
	ID              int64        `gorm:"primaryKey;autoIncrement"`
	Version         int64        `gorm:"not null;default:0"`
	Username        string       `gorm:"size:255;not null;uniqueIndex:uk_user_username;<-:create"`
	PasswordHash    string       `gorm:"size:255;not null" json:"-"`
	Alias           *string      `gorm:"size:128"`
	Bio             *string      `gorm:"size:512"`
	Avatar          *string      `gorm:"size:81"`
	Email           *string      `gorm:"size:256;uniqueIndex:uk_user_email"`
	DefaultPassword bool         `gorm:"not null;default:false"`
	Status          EnableStatus `gorm:"size:16;not null;default:ENABLED;check:status IN ('ENABLED','DISABLED')"`
	CreatedBy       *string      `gorm:"size:255"`
	CreatedAt       time.Time    `gorm:"not null;default:now();<-:create"`
	UpdatedAt       time.Time    `gorm:"not null;default:now()"`
	Roles           []SysRole    `gorm:"many2many:user_roles;joinForeignKey:UserID;joinReferences:RoleID;constraint:OnDelete:RESTRICT"`
}

func (SysUser) TableName() string {
	return "sys_user"
}
