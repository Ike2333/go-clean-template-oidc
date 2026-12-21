// Package model defines GORM persistence models for PostgreSQL.
package model

// All returns all GORM models ordered so parent tables precede foreign-key dependents.
func All() []any {
	return []any{
		&APIPermission{},
		&SysOrganization{},
		&SysRole{},
		&SysUser{},
		&Provider{}, &Identity{},
		&Media{},
		&Session{},
		&LoginLog{},
		&VisitorHour{},
		&Task{},
		&History{},
	}
}
