// Package rbac implements organization and role access rules.
package rbac

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"image/jpeg"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo"
	"github.com/evrone/go-clean-template/internal/usecase"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

type UseCase struct {
	repo    repo.RBACRepo
	catalog []entity.Permission
}

func New(r repo.RBACRepo, catalog []entity.Permission) usecase.RBAC {
	return newTraced(&UseCase{repo: r, catalog: catalog})
}

// Initialize returns a one-time password only after the seed transaction commits.
func (uc *UseCase) Initialize(ctx context.Context) (string, error) {
	password := uuid.NewString()

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return "", fmt.Errorf("RBAC - Initialize - bcrypt: %w", err)
	}

	codes := make([]string, len(uc.catalog))
	for i, p := range uc.catalog {
		codes[i] = p.Code
	}

	changed, err := uc.repo.Initialize(ctx, string(hash), codes)
	if err != nil {
		return "", fmt.Errorf("RBAC - Initialize - repo: %w", err)
	}

	if !changed {
		return "", nil
	}

	return password, nil
}

func (uc *UseCase) Authorize(ctx context.Context, actor entity.Actor) (*entity.Access, error) {
	user, err := uc.repo.Account(ctx, actor.ID)
	if err != nil {
		return nil, fmt.Errorf("RBAC - Authorize - account: %w", err)
	}

	if user.Status != entity.Enabled {
		return nil, entity.ErrInvalidCredentials
	}

	directory, err := uc.repo.Directory(ctx)
	if err != nil {
		return nil, fmt.Errorf("RBAC - Authorize - directory: %w", err)
	}

	a := &entity.Access{Actor: actor, Account: user, Directory: directory, Catalog: slices.Clone(uc.catalog), Options: []*entity.Organization{}, Permissions: []string{}, Global: []string{}}
	for i := range a.Catalog {
		a.Catalog[i].ID = directory.Permissions[a.Catalog[i].Code]
	}

	if err := resolve(a, actor); err != nil {
		return nil, err
	}

	return a, nil
}

func selectOrganization(a *entity.Access) {
	member, all := memberships(a)
	for _, o := range a.Directory.Organizations {
		if o.Code == entity.GlobalCode {
			if a.Privileged {
				a.Options = append([]*entity.Organization{o}, a.Options...)
			}
		} else if all || (member[o.ID] && o.Status == entity.Enabled) {
			a.Options = append(a.Options, o)
		}
	}

	for _, o := range a.Options {
		if a.Current == nil || o.ID == a.Actor.OrganizationID {
			a.Current = o
		}
	}
}

func resolvePermissions(a *entity.Access) {
	if a.Current == nil {
		return
	}

	global, domain := grants(a)
	for _, p := range a.Catalog {
		if p.Scope == entity.PrivilegedScope && !a.InGlobal() {
			continue
		}

		if global[p.ID] || domain[p.ID] {
			a.Permissions = append(a.Permissions, p.Code)
		}

		if global[p.ID] && globalOperation(p.Code) {
			a.Global = append(a.Global, p.Code)
		}
	}
}

func globalOperation(code string) bool {
	switch code {
	case entity.OrgQuery, entity.OrgModify, entity.OrgAdd, entity.OrgRemove, "user:query", "user:modify":
		return true
	default:
		return false
	}
}

func (uc *UseCase) mutate(ctx context.Context, actor entity.Actor, fn func(repo.RBACRepo, *entity.Access) error) error {
	return uc.repo.Mutate(ctx, func(tx repo.RBACRepo) error {
		locked := UseCase{repo: tx, catalog: uc.catalog}

		a, err := locked.Authorize(ctx, actor)
		if err != nil {
			return err
		}

		return fn(tx, a)
	})
}

func validCode(code string) bool {
	ok, err := regexp.MatchString("^[A-Za-z0-9:_-]+$", code)

	return err == nil && ok
}

func (uc *UseCase) Organization(ctx context.Context, actor entity.Actor, in *entity.OrganizationChange) (*entity.Organization, error) {
	err := uc.mutate(ctx, actor, func(tx repo.RBACRepo, a *entity.Access) error {
		if err := checkOrganization(a, in); err != nil {
			return err
		}

		return tx.SaveOrganization(ctx, &in.Organization, in.ChangeStatus)
	})

	return &in.Organization, err
}

func checkOrganization(a *entity.Access, in *entity.OrganizationChange) error {
	if in.ID != 0 {
		if err := existingOrganization(a, in); err != nil {
			return err
		}
	} else {
		if err := newOrganization(a, in); err != nil {
			return err
		}
	}

	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return entity.ErrInvalidInput
	}

	if in.ID == 0 || in.Move {
		return checkParent(a, in)
	}

	return nil
}

func preserveOrganization(old *entity.Organization, in *entity.OrganizationChange) error {
	in.Code, in.Status, in.Logo, in.CreatedAt = old.Code, old.Status, old.Logo, old.CreatedAt
	if !in.ChangeDescription {
		in.Description = old.Description
	}

	if !in.Move {
		in.ParentID = old.ParentID
	}

	if old.Code == entity.GlobalCode && in.ParentID != nil {
		return entity.ErrForbidden
	}

	return nil
}

func checkParent(a *entity.Access, in *entity.OrganizationChange) error {
	if in.ParentID == nil {
		if !slices.Contains(a.Global, a.Actor.Permission) {
			return entity.ErrForbidden
		}

		return nil
	}

	id := *in.ParentID
	if a.Organization(id) == nil {
		return entity.ErrNotFound
	}

	if !a.Manage(id) {
		return entity.ErrForbidden
	}

	if a.InSubtree(id, in.ID) {
		return entity.ErrInvalidInput
	}

	return nil
}

func (uc *UseCase) Role(ctx context.Context, actor entity.Actor, in *entity.Role) (*entity.Role, error) {
	err := uc.mutate(ctx, actor, func(tx repo.RBACRepo, a *entity.Access) error {
		if err := checkRole(a, in); err != nil {
			return err
		}

		return tx.SaveRole(ctx, in)
	})

	return in, err
}

func checkRole(a *entity.Access, in *entity.Role) error {
	org := a.Current
	if org.Status != entity.Enabled || in.OrganizationID != 0 && in.OrganizationID != org.ID {
		return entity.ErrForbidden
	}

	in.OrganizationID, in.OrganizationName, in.Privileged = org.ID, org.Name, a.InGlobal()

	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return entity.ErrInvalidInput
	}

	in.PermissionIDs = unique(in.PermissionIDs)
	if in.ID == 0 {
		if !validCode(in.Code) {
			return entity.ErrInvalidInput
		}

		if in.Code == entity.AdminRole {
			return entity.ErrConflict
		}

		in.Code = org.Code + "." + in.Code

		return validateGrants(a, in.PermissionIDs)
	}

	return editRole(a, in)
}

func editRole(a *entity.Access, in *entity.Role) error {
	old := a.Directory.Roles[in.ID]
	if old == nil || old.OrganizationID != in.OrganizationID {
		return entity.ErrNotFound
	}

	in.Code, in.CreatedAt = old.Code, old.CreatedAt
	if old.Code == entity.AdminRole {
		if old.Status != in.Status || !slices.Equal(old.PermissionIDs, in.PermissionIDs) {
			return entity.ErrForbidden
		}

		return nil
	}

	if slices.Contains(a.Account.RoleIDs, in.ID) {
		return entity.ErrForbidden
	}

	if old.DisabledByOrg {
		return entity.ErrConflict
	}

	grants := slices.Clone(in.PermissionIDs)
	if old.Status == entity.Enabled || in.Status == entity.Disabled {
		grants = slices.DeleteFunc(grants, func(id int64) bool { return slices.Contains(old.PermissionIDs, id) })
	}

	return validateGrants(a, grants)
}

func unique(ids []int64) []int64 {
	result := append([]int64{}, ids...)
	slices.Sort(result)

	return slices.Compact(result)
}

func validateGrants(a *entity.Access, ids []int64) error {
	valid := make(map[int64]bool)
	for _, p := range a.Catalog {
		valid[p.ID] = slices.Contains(a.Permissions, p.Code)
	}

	for _, id := range ids {
		allowed, ok := valid[id]
		if !ok {
			return entity.ErrInvalidInput
		}

		if !allowed {
			return entity.ErrForbidden
		}
	}

	return nil
}

func (uc *UseCase) Users(ctx context.Context, a *entity.Access, q *entity.Query) (*entity.Page[entity.Account], error) {
	q.OrganizationID = a.Current.ID
	q.Unassigned = a.Privileged
	q.Enroll = a.CanEnroll() && q.Keyword != ""

	return uc.repo.Accounts(ctx, q)
}

func (uc *UseCase) User(ctx context.Context, a *entity.Access, id int64) (*entity.Account, error) {
	target, err := uc.repo.Account(ctx, id)
	if err != nil {
		return nil, err
	}

	if !visible(a, target) && !a.CanEnroll() {
		return nil, entity.ErrNotFound
	}

	return target, nil
}

func (uc *UseCase) Logs(ctx context.Context, q *entity.Query) (*entity.Page[entity.LoginLog], error) {
	if q.From != nil && q.To != nil && q.From.After(*q.To) {
		return nil, entity.ErrInvalidInput
	}

	return uc.repo.Logs(ctx, q)
}

func visible(a *entity.Access, target *entity.Account) bool {
	if len(target.RoleIDs) == 0 {
		return a.Privileged
	}

	for _, id := range target.RoleIDs {
		if role := a.Directory.Roles[id]; role != nil && role.OrganizationID == a.Current.ID {
			return true
		}
	}

	return false
}

func (uc *UseCase) Account(ctx context.Context, actor entity.Actor, in *entity.AccountChange) (*entity.Account, error) {
	var hash string

	if in.Password != "" {
		if strings.TrimSpace(in.Password) == "" {
			return nil, entity.ErrInvalidInput
		}

		encoded, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
		if err != nil {
			return nil, entity.ErrInvalidInput
		}

		hash = string(encoded)
	}

	err := uc.mutate(ctx, actor, func(tx repo.RBACRepo, a *entity.Access) error {
		if actor.Personal {
			profile := *a.Account
			profile.Alias, profile.Profile, profile.Email = in.Alias, in.Profile, in.Email
			in.Account = profile

			return tx.SaveAccount(ctx, &in.Account, "", a.Account.Username)
		}

		if err := prepareAccount(ctx, tx, a, in); err != nil {
			return err
		}

		if err := assignRoles(a, in); err != nil {
			return err
		}

		return tx.SaveAccount(ctx, &in.Account, hash, a.Account.Username)
	})

	return &in.Account, err
}

func editAccount(a *entity.Access, target *entity.Account, in *entity.AccountChange) error {
	if err := checkTarget(a, target, in); err != nil {
		return err
	}

	if in.Status == "" {
		in.Status = target.Status
	}

	if err := manageable(a, target, in.Status != target.Status || in.Password != ""); err != nil {
		return err
	}

	in.Username, in.CreatedAt, in.DefaultPassword, in.Avatar = target.Username, target.CreatedAt, target.DefaultPassword, target.Avatar
	if err := protectAdmin(a, target, in); err != nil {
		return err
	}

	if in.RoleIDs == nil {
		in.RoleIDs = slices.Clone(target.RoleIDs)

		return nil
	}

	return retainOtherRoles(a, target, in)
}

func isAdmin(a *entity.Access, target *entity.Account) bool {
	if target.Username == entity.AdminUsername {
		return true
	}

	for _, id := range target.RoleIDs {
		if role := a.Directory.Roles[id]; role != nil && role.Code == entity.AdminRole {
			return true
		}
	}

	return false
}

func manageable(a *entity.Access, target *entity.Account, credentials bool) error {
	if a.Super {
		return nil
	}

	for _, id := range target.RoleIDs {
		role := a.Directory.Roles[id]
		if role == nil {
			return entity.ErrConflict
		}

		if err := checkPrivileged(a, role); err != nil {
			return err
		}

		if credentials && !a.Privileged && (role.OrganizationID != a.Current.ID || !slices.Contains(a.Account.RoleIDs, id)) {
			return entity.ErrForbidden
		}
	}

	return nil
}

func retainOtherRoles(a *entity.Access, target *entity.Account, in *entity.AccountChange) error {
	for _, id := range in.RoleIDs {
		role := a.Directory.Roles[id]
		if role == nil {
			return entity.ErrInvalidInput
		}

		if role.OrganizationID != a.Current.ID {
			return entity.ErrForbidden
		}
	}

	for _, id := range target.RoleIDs {
		if a.Directory.Roles[id].OrganizationID != a.Current.ID {
			in.RoleIDs = append(in.RoleIDs, id)
		}
	}

	return nil
}

func assignRoles(a *entity.Access, in *entity.AccountChange) error {
	in.RoleIDs = unique(in.RoleIDs)
	for _, id := range in.RoleIDs {
		role := a.Directory.Roles[id]
		if role == nil {
			return entity.ErrInvalidInput
		}

		if role.OrganizationID != a.Current.ID {
			if in.ID == 0 {
				return entity.ErrForbidden
			}

			continue
		}

		if err := adminAssignment(a, in, role); err != nil {
			return err
		}

		if !a.Super {
			if err := allowedRole(a, role); err != nil {
				return err
			}
		}
	}

	return nil
}

func allowedRole(a *entity.Access, role *entity.Role) error {
	if a.Privileged {
		return validateGrants(a, role.PermissionIDs)
	}

	if role.Status != entity.Enabled || !slices.Contains(a.Account.RoleIDs, role.ID) {
		return entity.ErrForbidden
	}

	return nil
}

func (uc *UseCase) Remove(ctx context.Context, actor entity.Actor, ids []int64) error {
	return uc.mutate(ctx, actor, func(tx repo.RBACRepo, a *entity.Access) error {
		for _, id := range ids {
			if err := checkDelete(ctx, tx, a, id); err != nil {
				return err
			}
		}

		return tx.Remove(ctx, actor.Permission, unique(ids))
	})
}

func checkDelete(ctx context.Context, tx repo.RBACRepo, a *entity.Access, id int64) error {
	switch a.Actor.Permission {
	case entity.OrgRemove:
		return deleteOrganization(a, id)
	case entity.RoleRemove:
		return deleteRole(a, id)
	case entity.UserRemove:
		user, err := tx.Account(ctx, id)
		if err != nil {
			return err
		}

		return deleteUser(a, user)
	case entity.LogRemove:
		return nil
	default:
		return entity.ErrForbidden
	}
}

func deleteRole(a *entity.Access, id int64) error {
	role := a.Directory.Roles[id]
	if role == nil || role.OrganizationID != a.Current.ID {
		return entity.ErrNotFound
	}

	if role.Code == entity.AdminRole || slices.Contains(a.Account.RoleIDs, id) {
		return entity.ErrForbidden
	}

	if len(role.PermissionIDs) != 0 {
		return entity.ErrConflict
	}

	return nil
}

func deleteUser(a *entity.Access, user *entity.Account) error {
	if !visible(a, user) {
		return entity.ErrNotFound
	}

	if user.ID == a.Account.ID || user.Username == entity.AdminUsername {
		return entity.ErrForbidden
	}

	if err := manageable(a, user, false); err != nil {
		return err
	}

	if len(user.RoleIDs) != 0 {
		return entity.ErrConflict
	}

	return nil
}

func memberships(a *entity.Access) (member map[int64]bool, all bool) {
	member = make(map[int64]bool)
	all = false

	for _, id := range a.Account.RoleIDs {
		role := a.Directory.Roles[id]
		if role == nil || role.Status != entity.Enabled {
			continue
		}

		member[role.OrganizationID] = true
		if role.Privileged {
			a.Privileged = true
			a.Super = a.Super || role.Code == entity.AdminRole
			all = all || slices.Contains(role.PermissionIDs, a.Directory.Permissions[entity.OrgQuery])
		}
	}

	return member, all
}

func grants(a *entity.Access) (global, domain map[int64]bool) {
	global, domain = map[int64]bool{}, map[int64]bool{}

	for _, id := range a.Account.RoleIDs {
		role := a.Directory.Roles[id]
		if role == nil || role.Status != entity.Enabled {
			continue
		}

		for _, pid := range role.PermissionIDs {
			if role.Privileged {
				global[pid] = true
			}

			if role.OrganizationID == a.Current.ID {
				domain[pid] = true
			}
		}
	}

	return global, domain
}

func resolve(a *entity.Access, actor entity.Actor) error {
	selectOrganization(a)

	if actor.OrganizationID != 0 && !actor.Personal && (a.Current == nil || a.Current.ID != actor.OrganizationID) {
		return entity.ErrForbidden
	}

	resolvePermissions(a)

	if actor.Permission != "" && !slices.Contains(a.Permissions, actor.Permission) {
		return entity.ErrForbidden
	}

	return nil
}

func existingOrganization(a *entity.Access, in *entity.OrganizationChange) error {
	old := a.Organization(in.ID)
	if old == nil {
		return entity.ErrNotFound
	}

	if !a.Manage(in.ID) {
		return entity.ErrForbidden
	}

	if old.Code == entity.GlobalCode && (in.ChangeStatus || !a.InGlobal()) {
		return entity.ErrForbidden
	}

	if in.ChangeStatus {
		status := in.Status
		in.Organization = *old
		in.Status = status

		return nil
	}

	if err := preserveOrganization(old, in); err != nil {
		return err
	}

	return nil
}

func prepareAccount(ctx context.Context, tx repo.RBACRepo, a *entity.Access, in *entity.AccountChange) error {
	if in.ID != 0 {
		target, err := tx.Account(ctx, in.ID)
		if err != nil {
			return err
		}

		return editAccount(a, target, in)
	}

	if strings.TrimSpace(in.Username) == "" || strings.IndexFunc(in.Username, unicode.IsSpace) >= 0 || in.Password == "" {
		return entity.ErrInvalidInput
	} else if exists, err := tx.UsernameExists(ctx, in.Username); err != nil {
		return err
	} else if exists {
		return entity.ErrConflict
	}

	return nil
}

func protectAdmin(a *entity.Access, target *entity.Account, in *entity.AccountChange) error {
	if isAdmin(a, target) {
		revoke := target.Username != entity.AdminUsername && a.Super && a.InGlobal() && in.RoleIDs != nil && len(in.RoleIDs) == 0
		if in.Status == entity.Disabled {
			return entity.ErrInvalidInput
		}

		if in.RoleIDs != nil && !revoke {
			return entity.ErrForbidden
		}
	}

	return nil
}

func checkPrivileged(a *entity.Access, role *entity.Role) error {
	if role.Privileged {
		if !a.InGlobal() || role.Code == entity.AdminRole {
			return entity.ErrForbidden
		}

		if err := validateGrants(a, role.PermissionIDs); err != nil {
			return err
		}
	}

	return nil
}

func adminAssignment(a *entity.Access, in *entity.AccountChange, role *entity.Role) error {
	if role.Code == entity.AdminRole {
		if !a.Super || !a.InGlobal() {
			return entity.ErrForbidden
		}

		if len(in.RoleIDs) != 1 {
			return entity.ErrInvalidInput
		}

		in.Status = entity.Enabled
	}

	return nil
}

func deleteOrganization(a *entity.Access, id int64) error {
	org := a.Organization(id)
	if org == nil {
		return entity.ErrNotFound
	}

	if org.Code == entity.GlobalCode {
		return entity.ErrForbidden
	}

	for _, o := range a.Directory.Organizations {
		if o.ParentID != nil && *o.ParentID == id {
			return entity.ErrConflict
		}
	}

	return nil
}

func newOrganization(a *entity.Access, in *entity.OrganizationChange) error {
	if in.Code == entity.GlobalCode {
		return entity.ErrConflict
	}

	if !validCode(in.Code) {
		return entity.ErrInvalidInput
	}

	if in.ParentID == nil && !slices.Contains(a.Global, entity.OrgAdd) {
		in.ParentID = &a.Current.ID
	}

	return nil
}

func checkTarget(a *entity.Access, target *entity.Account, in *entity.AccountChange) error {
	if !visible(a, target) && (!a.CanEnroll() || in.RoleIDs == nil) {
		return entity.ErrNotFound
	}

	if target.ID == a.Account.ID && (in.RoleIDs != nil || in.Status == entity.Disabled) {
		return entity.ErrForbidden
	}

	return nil
}

const (
	_avatarTTL    = 5 * time.Minute
	_logoTTL      = 10 * time.Minute
	_maxImageEdge = 1024
)

func mayEditImage(a *entity.Access, orgID int64) bool {
	if orgID == 0 {
		return a.Actor.Personal
	}

	org := a.Organization(orgID)

	return org != nil && a.Actor.Permission == entity.OrgModify && a.Manage(orgID) && (org.Code != entity.GlobalCode || a.InGlobal())
}

func digest(token string) string {
	sum := sha256.Sum256([]byte(token))

	return hex.EncodeToString(sum[:])
}

func (uc *UseCase) Reserve(ctx context.Context, a *entity.Access, orgID int64, size int) (*entity.Upload, error) {
	if !mayEditImage(a, orgID) {
		return nil, entity.ErrForbidden
	}

	if size < 1 || size > entity.MaxImageSize {
		return nil, entity.ErrInvalidInput
	}

	ttl := _avatarTTL
	if orgID != 0 {
		ttl = _logoTTL
	}

	token := rand.Text()

	ticket := &entity.Upload{Key: uuid.NewString(), Owner: a.Actor.ID, OrganizationID: orgID, Digest: digest(token), Size: size, ExpiresAt: time.Now().Add(ttl)}
	if err := uc.repo.Reserve(ctx, ticket); err != nil {
		return nil, fmt.Errorf("RBAC - Reserve: %w", err)
	}

	ticket.Token = token

	return ticket, nil
}

func (uc *UseCase) StoreImage(ctx context.Context, key, token string, data []byte) error {
	if token == "" {
		return entity.ErrForbidden
	}

	if len(data) > entity.MaxImageSize {
		return entity.ErrInvalidInput
	}

	cfg, err := jpeg.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width > _maxImageEdge || cfg.Height > _maxImageEdge {
		return entity.ErrInvalidInput
	}

	if _, err := jpeg.Decode(bytes.NewReader(data)); err != nil {
		return entity.ErrInvalidInput
	}

	if err := uc.repo.StoreImage(ctx, key, digest(token), data); err != nil {
		return fmt.Errorf("RBAC - StoreImage: %w", err)
	}

	return nil
}

func (uc *UseCase) Image(ctx context.Context, key string) ([]byte, error) {
	data, err := uc.repo.Image(ctx, key)
	if err != nil {
		return nil, fmt.Errorf("RBAC - Image: %w", err)
	}

	return data, nil
}

func (uc *UseCase) Attach(ctx context.Context, actor entity.Actor, orgID int64, key, url string) error {
	return uc.mutate(ctx, actor, func(tx repo.RBACRepo, a *entity.Access) error {
		if !mayEditImage(a, orgID) {
			return entity.ErrForbidden
		}

		return tx.Attach(ctx, actor.ID, orgID, key, url)
	})
}
