// Package rbac persists the organization hierarchy, roles and permissions.
package rbac

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/repo/persistent/model"
	"github.com/evrone/go-clean-template/pkg/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type Repo struct{ db *gorm.DB }

func New(pg *postgres.Postgres) repo.RBACRepo { return newTraced(&Repo{db: pg.DB}) }

// Serialize hierarchy and grant changes across application instances.
func (r *Repo) write(ctx context.Context, fn func(*gorm.DB) error) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SELECT pg_advisory_xact_lock(hashtext('rbac.hierarchy'))").Error; err != nil {
			return err
		}

		return fn(tx)
	})
}

func (r *Repo) Initialize(ctx context.Context, hash string, codes []string) (bool, error) {
	var changed bool

	err := r.write(ctx, func(tx *gorm.DB) error {
		role, err := adminRole(tx, codes)
		if err != nil {
			return err
		}

		admin := model.SysUser{Username: entity.AdminUsername}
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("username = ?", admin.Username).FirstOrInit(&admin).Error; err != nil {
			return err
		}

		if err := syncPassword(tx, &admin, hash); err != nil {
			return err
		}

		changed = admin.DefaultPassword

		admin.Status = model.StatusEnabled
		if err := tx.Save(&admin).Error; err != nil {
			return err
		}

		return tx.Model(&admin).Omit("Roles.*").Association("Roles").Replace(role)
	})
	if err != nil {
		return false, fmt.Errorf("RBACRepo - Initialize: %w", err)
	}

	return changed, nil
}

func adminRole(tx *gorm.DB, codes []string) (*model.SysRole, error) {
	org := model.SysOrganization{Code: entity.GlobalCode, Name: "Global"}
	if err := tx.Where("code = ?", org.Code).FirstOrCreate(&org).Error; err != nil {
		return nil, err
	}

	entries := make([]model.APIPermission, len(codes))
	for i, code := range codes {
		entries[i].Code = code
	}

	if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&entries).Error; err != nil {
		return nil, err
	}

	var grants []model.APIPermission
	if err := tx.Where("code IN ?", codes).Find(&grants).Error; err != nil {
		return nil, err
	}

	description := "root admin"

	role := model.SysRole{Code: entity.AdminRole, Name: "Administrator", Description: &description, OrganizationID: org.ID}
	if err := tx.Where("code = ?", role.Code).FirstOrInit(&role).Error; err != nil {
		return nil, err
	}

	role.Status = model.StatusEnabled

	role.DisabledByOrg = false
	if err := tx.Save(&role).Error; err != nil {
		return nil, err
	}

	if err := tx.Model(&role).Omit("Permissions.*").Association("Permissions").Append(grants); err != nil {
		return nil, err
	}

	return &role, nil
}

func syncPassword(tx *gorm.DB, admin *model.SysUser, hash string) error {
	if admin.ID == 0 {
		alias := "Administrator"
		admin.Alias = &alias
		admin.DefaultPassword = true
	}

	if !admin.DefaultPassword {
		return nil
	}

	admin.PasswordHash = hash

	return tx.Where("user_id = ?", admin.ID).Delete(&model.Session{}).Error
}

func (r *Repo) Mutate(ctx context.Context, fn func(repo.RBACRepo) error) error {
	err := r.write(ctx, func(tx *gorm.DB) error { return fn(newTraced(&Repo{db: tx})) })
	if errors.Is(err, gorm.ErrDuplicatedKey) || errors.Is(err, gorm.ErrForeignKeyViolated) {
		return entity.ErrConflict
	}

	if err != nil {
		return fmt.Errorf("RBACRepo - Mutate: %w", err)
	}

	return nil
}

func (r *Repo) Directory(ctx context.Context) (*entity.Directory, error) {
	orgs, err := gorm.G[model.SysOrganization](r.db).Order("id").Find(ctx)
	if err != nil {
		return nil, fmt.Errorf("RBACRepo - Directory - organizations: %w", err)
	}

	permissions, err := gorm.G[model.APIPermission](r.db).Find(ctx)
	if err != nil {
		return nil, fmt.Errorf("RBACRepo - Directory - permissions: %w", err)
	}

	roles, err := gorm.G[model.SysRole](r.db).Preload("Permissions", nil).Find(ctx)
	if err != nil {
		return nil, fmt.Errorf("RBACRepo - Directory - roles: %w", err)
	}

	d := &entity.Directory{Permissions: make(map[string]int64), Roles: make(map[int64]*entity.Role)}
	byID := make(map[int64]*model.SysOrganization)

	for i := range orgs {
		o := &orgs[i]
		byID[o.ID] = o
		d.Organizations = append(d.Organizations, organization(o))
	}

	for _, p := range permissions {
		d.Permissions[p.Code] = p.ID
	}

	for i := range roles {
		row := &roles[i]

		org := byID[row.OrganizationID]
		if org == nil {
			return nil, entity.ErrConflict
		}

		role := &entity.Role{ID: row.ID, Name: row.Name, Code: row.Code, Description: row.Description, Status: string(row.Status), DisabledByOrg: row.DisabledByOrg, OrganizationID: org.ID, OrganizationName: org.Name, Privileged: org.Code == entity.GlobalCode, CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt, PermissionIDs: []int64{}}
		for _, p := range row.Permissions {
			role.PermissionIDs = append(role.PermissionIDs, p.ID)
		}

		slices.Sort(role.PermissionIDs)
		d.Roles[role.ID] = role
	}

	return d, nil
}

func organization(o *model.SysOrganization) *entity.Organization {
	return &entity.Organization{ID: o.ID, Code: o.Code, Name: o.Name, ParentID: o.ParentID, Status: string(o.Status), Logo: o.Logo, Description: o.Description, CreatedAt: o.CreatedAt, UpdatedAt: o.UpdatedAt}
}

func account(u *model.SysUser) *entity.Account {
	result := &entity.Account{ID: u.ID, Username: u.Username, Alias: u.Alias, Avatar: u.Avatar, Email: u.Email, Profile: u.Bio, Status: string(u.Status), DefaultPassword: u.DefaultPassword, CreatedAt: u.CreatedAt, UpdatedAt: u.UpdatedAt, RoleIDs: []int64{}}
	for i := range u.Roles {
		result.RoleIDs = append(result.RoleIDs, u.Roles[i].ID)
	}

	slices.Sort(result.RoleIDs)

	return result
}

func (r *Repo) Account(ctx context.Context, id int64) (*entity.Account, error) {
	row, err := gorm.G[model.SysUser](r.db).Omit("password_hash").Preload("Roles", nil).Where("id = ?", id).First(ctx)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, entity.ErrNotFound
	}

	if err != nil {
		return nil, fmt.Errorf("RBACRepo - Account: %w", err)
	}

	return account(&row), nil
}

func (r *Repo) Accounts(ctx context.Context, query *entity.Query) (*entity.Page[entity.Account], error) {
	db := r.db.WithContext(ctx).Model(&model.SysUser{})
	membership := r.db.Table("user_roles").Select("1").Where("user_roles.user_id = sys_user.id")
	assigned := r.db.Table("user_roles").Select("1").Joins("JOIN sys_role ON sys_role.id = user_roles.role_id").Where("user_roles.user_id = sys_user.id AND sys_role.organization_id = ?", query.OrganizationID)

	db = db.Where("(EXISTS (?) OR (? AND NOT EXISTS (?)) OR (? AND lower(username) = lower(?)))", assigned, query.Unassigned, membership, query.Enroll, query.Keyword)
	if query.Keyword != "" {
		pattern := "%" + query.Keyword + "%"
		db = db.Where("(username ILIKE ? OR alias ILIKE ? OR email ILIKE ?)", pattern, pattern, pattern)
	}

	if query.Status != "" {
		db = db.Where("status = ?", query.Status)
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, err
	}

	var rows []model.SysUser
	if err := db.Omit("password_hash").Preload("Roles").Order("id DESC").Offset(query.Page * query.Size).Limit(query.Size).Find(&rows).Error; err != nil {
		return nil, err
	}

	page := &entity.Page[entity.Account]{Info: query.Info(total), Content: make([]entity.Account, len(rows))}
	for i := range rows {
		page.Content[i] = *account(&rows[i])
	}

	return page, nil
}

func (r *Repo) Logs(ctx context.Context, query *entity.Query) (*entity.Page[entity.LoginLog], error) {
	db := r.db.WithContext(ctx).Model(&model.LoginLog{})
	if query.Keyword != "" {
		db = db.Where("username ILIKE ?", "%"+query.Keyword+"%")
	}

	if query.Method != "" {
		db = db.Where("login_method = ?", query.Method)
	}

	if query.From != nil {
		db = db.Where("login_at >= ?", query.From)
	}

	if query.To != nil {
		db = db.Where("login_at <= ?", query.To)
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, err
	}

	var rows []model.LoginLog
	if err := db.Order("id DESC").Offset(query.Page * query.Size).Limit(query.Size).Find(&rows).Error; err != nil {
		return nil, err
	}

	page := &entity.Page[entity.LoginLog]{Info: query.Info(total), Content: make([]entity.LoginLog, len(rows))}
	for i := range rows {
		l := &rows[i]
		page.Content[i] = entity.LoginLog{ID: l.ID, UserID: l.UserID, Username: l.Username, At: l.LoginAt, Method: l.LoginMethod, IP: l.IP, Agent: l.UserAgent}
	}

	return page, nil
}

func (r *Repo) SaveOrganization(ctx context.Context, org *entity.Organization, cascade bool) error {
	db := r.db.WithContext(ctx)

	row := model.SysOrganization{ID: org.ID, Code: org.Code, Name: org.Name, Logo: org.Logo, Description: org.Description, ParentID: org.ParentID, Status: model.EnableStatus(org.Status), CreatedAt: org.CreatedAt}
	if err := db.Save(&row).Error; err != nil {
		return err
	}

	*org = *organization(&row)

	if !cascade {
		return nil
	}

	roles := db.Model(&model.SysRole{}).Where("organization_id = ?", row.ID)

	disable := row.Status == model.StatusDisabled
	if disable {
		roles = roles.Where("status = ?", model.StatusEnabled)
	} else {
		roles = roles.Where("disabled_by_org = ?", true)
	}

	return roles.Updates(map[string]any{"status": row.Status, "disabled_by_org": disable}).Error
}

func (r *Repo) SaveRole(ctx context.Context, role *entity.Role) error {
	db := r.db.WithContext(ctx)

	row := model.SysRole{ID: role.ID, Code: role.Code, Name: role.Name, Description: role.Description, Status: model.EnableStatus(role.Status), DisabledByOrg: role.DisabledByOrg, OrganizationID: role.OrganizationID, CreatedAt: role.CreatedAt}
	if err := db.Save(&row).Error; err != nil {
		return err
	}

	role.ID, role.CreatedAt, role.UpdatedAt = row.ID, row.CreatedAt, row.UpdatedAt

	permissions := make([]model.APIPermission, len(role.PermissionIDs))
	for i, id := range role.PermissionIDs {
		permissions[i].ID = id
	}

	return db.Model(&row).Omit("Permissions.*").Association("Permissions").Replace(permissions)
}

func (r *Repo) SaveAccount(ctx context.Context, a *entity.Account, hash, creator string) error {
	db := r.db.WithContext(ctx)

	row := model.SysUser{ID: a.ID, Username: a.Username, PasswordHash: hash, Alias: a.Alias, Bio: a.Profile, Avatar: a.Avatar, Email: a.Email, Status: model.EnableStatus(a.Status), CreatedBy: &creator}
	if a.ID == 0 {
		if err := db.Create(&row).Error; err != nil {
			return err
		}

		a.ID, a.CreatedAt = row.ID, row.CreatedAt
	} else {
		if err := updateAccount(db, &row, a, hash); err != nil {
			return err
		}
	}

	a.UpdatedAt = row.UpdatedAt

	roles := make([]model.SysRole, len(a.RoleIDs))
	for i, id := range a.RoleIDs {
		roles[i].ID = id
	}

	return db.Model(&row).Omit("Roles.*").Association("Roles").Replace(roles)
}

func (r *Repo) Remove(ctx context.Context, kind string, ids []int64) error {
	db := r.db.WithContext(ctx)

	switch kind {
	case entity.OrgRemove:
		if err := db.Where("organization_id IN ?", ids).Delete(&model.Media{}).Error; err != nil {
			return err
		}

		return db.Delete(&model.SysOrganization{}, ids).Error
	case entity.RoleRemove:
		return db.Delete(&model.SysRole{}, ids).Error
	case entity.UserRemove:
		if err := db.Where("owner IN ? AND (organization_id = 0 OR NOT confirmed)", ids).Delete(&model.Media{}).Error; err != nil {
			return err
		}

		return db.Delete(&model.SysUser{}, ids).Error
	case entity.LogRemove:
		return db.Delete(&model.LoginLog{}, ids).Error
	default:
		return entity.ErrForbidden
	}
}

func updateAccount(db *gorm.DB, row *model.SysUser, a *entity.Account, hash string) error {
	fields := []string{"Alias", "Bio", "Avatar", "Email", "Status", "UpdatedAt"}
	if hash != "" {
		fields = append(fields, "PasswordHash", "DefaultPassword")
		a.DefaultPassword = false
	}

	if err := db.Model(row).Select(fields).Updates(row).Error; err != nil {
		return err
	}

	if hash != "" || a.Status == entity.Disabled {
		if err := db.Where("user_id = ?", a.ID).Delete(&model.Session{}).Error; err != nil {
			return err
		}
	}

	return nil
}

func (r *Repo) Reserve(ctx context.Context, ticket *entity.Upload) error {
	err := r.write(ctx, func(tx *gorm.DB) error {
		// A new reservation supersedes the caller's previous unconfirmed upload for this target.
		if err := tx.Where("NOT confirmed AND (expires_at <= ? OR (owner = ? AND organization_id = ?))", time.Now(), ticket.Owner, ticket.OrganizationID).Delete(&model.Media{}).Error; err != nil {
			return err
		}

		row := model.Media{Key: ticket.Key, Owner: ticket.Owner, OrganizationID: ticket.OrganizationID, Digest: ticket.Digest, Size: ticket.Size, ExpiresAt: ticket.ExpiresAt}

		return tx.Create(&row).Error
	})
	if err != nil {
		return fmt.Errorf("RBACRepo - Reserve: %w", err)
	}

	return nil
}

func (r *Repo) StoreImage(ctx context.Context, key, digest string, data []byte) error {
	n, err := gorm.G[model.Media](r.db).Where("key = ? AND digest = ? AND size = ?", key, digest, len(data)).
		Where("data IS NULL AND expires_at > ?", time.Now()).Update(ctx, "data", data)
	if err != nil {
		return fmt.Errorf("RBACRepo - StoreImage: %w", err)
	}

	if n != 1 {
		return entity.ErrForbidden
	}

	return nil
}

func (r *Repo) Image(ctx context.Context, key string) ([]byte, error) {
	row, err := gorm.G[model.Media](r.db).Select("data").Where("key = ? AND confirmed", key).First(ctx)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, entity.ErrNotFound
	}

	if err != nil {
		return nil, fmt.Errorf("RBACRepo - Image: %w", err)
	}

	return row.Data, nil
}

// Attach runs within Mutate, so publishing, updating the reference and replacing
// the preceding image all commit or roll back together.
func (r *Repo) Attach(ctx context.Context, owner, orgID int64, key, url string) error {
	db := r.db.WithContext(ctx)

	old := db.Where("confirmed AND organization_id = ? AND key <> ?", orgID, key)
	if orgID == 0 {
		old = old.Where("owner = ?", owner)
	}

	if err := old.Delete(&model.Media{}).Error; err != nil {
		return err
	}

	var value *string

	if key != "" {
		result := db.Model(&model.Media{}).Where("key = ? AND owner = ? AND organization_id = ?", key, owner, orgID).
			Where("data IS NOT NULL AND (confirmed OR expires_at > ?)", time.Now()).Update("confirmed", true)
		if result.Error != nil {
			return result.Error
		}

		if result.RowsAffected != 1 {
			return entity.ErrForbidden
		}

		value = &url
	}

	if orgID == 0 {
		return db.Model(&model.SysUser{}).Where("id = ?", owner).Update("avatar", value).Error
	}

	return db.Model(&model.SysOrganization{}).Where("id = ?", orgID).Update("logo", value).Error
}

func (r *Repo) UsernameExists(ctx context.Context, name string) (bool, error) {
	n, err := gorm.G[model.SysUser](r.db).Where("username = ?", name).Count(ctx, "id")
	if err != nil {
		return false, fmt.Errorf("rbacRepo - UsernameExists: %w", err)
	}

	return n != 0, nil
}
