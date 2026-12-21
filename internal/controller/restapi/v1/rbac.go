package v1

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/evrone/go-clean-template/internal/controller/restapi/middleware"
	"github.com/evrone/go-clean-template/internal/controller/restapi/problem"
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/request"
	"github.com/evrone/go-clean-template/internal/controller/restapi/v1/response"
	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/gin-gonic/gin"
)

const _modifyOrgName = "修改组织"

type managementRoute struct {
	code, name, method, path string
	privileged               bool
	handle                   func(*V1, *gin.Context, *managementRequest)
}

func managementCatalog() []managementRoute {
	return []managementRoute{
		{entity.TaskAdd, "创建任务", http.MethodPost, "/tasks/", false, (*V1).createTask},
		{entity.TaskList, "查看任务列表", http.MethodGet, "/tasks/", false, (*V1).listTasks},
		{entity.TaskDetail, "查看任务详情", http.MethodGet, "/tasks/:taskId", false, (*V1).getTask},
		{entity.TaskModify, "修改任务", http.MethodPut, "/tasks/:taskId", false, (*V1).updateTask},
		{entity.TaskTransition, "变更任务状态", http.MethodPatch, "/tasks/:taskId/status", false, (*V1).transitionTask},
		{entity.TaskRemove, "删除任务", http.MethodDelete, "/tasks/:taskId", false, (*V1).deleteTask},
		{entity.Translate, "翻译文本", http.MethodPost, "/translation/do-translate", false, (*V1).doTranslate},
		{entity.TranslationList, "查询翻译历史", http.MethodGet, "/translation/history", false, (*V1).history},

		{"oidc-provider:query", "查询 OIDC 身份提供方", http.MethodGet, "/oidc-provider", true, (*V1).providers},
		{"oidc-provider:add", "新增 OIDC 身份提供方", http.MethodPost, "/oidc-provider", true, (*V1).createProvider},
		{"oidc-provider:modify", "修改 OIDC 身份提供方", http.MethodPut, "/oidc-provider/:providerId", true, (*V1).updateProvider},
		{"oidc-provider:remove", "删除 OIDC 身份提供方", http.MethodDelete, "/oidc-provider/:providerId", true, (*V1).deleteProvider},
		{"oidc-client:query", "查询 OIDC 接入方", http.MethodGet, "/oidc-client", true, (*V1).oidcClients},
		{"oidc-client:query", "查询 OIDC 接入方", http.MethodGet, "/oidc-client/:clientId", true, (*V1).oidcClient},
		{"oidc-client:add", "新增 OIDC 接入方", http.MethodPost, "/oidc-client", true, (*V1).createClient},
		{"oidc-client:modify", "修改 OIDC 接入方", http.MethodPut, "/oidc-client/:clientId", true, (*V1).updateClient},
		{"oidc-client:remove", "删除 OIDC 接入方", http.MethodDelete, "/oidc-client/:clientId", true, (*V1).deleteClient},

		{"monitor:query", "查看仪表盘", http.MethodGet, "/monitor/overview", true, (*V1).overview},
		{"monitor:visitor-history", "查看访客趋势", http.MethodGet, "/monitor/history", true, (*V1).visitorHistory},
		{"monitor:query", "查看仪表盘", http.MethodGet, "/monitor/api-frequency", true, (*V1).apiFrequency},
		{"monitor:query", "查看仪表盘", http.MethodGet, "/monitor/api-frequency/hotspots", true, (*V1).hotspots},
		{"monitor:query", "查看仪表盘", http.MethodGet, "/monitor/runtime", true, (*V1).runtime},

		{"organization:query", "查询组织", http.MethodGet, "/organization", false, (*V1).listOrganizations},
		{"organization:query", "查询组织", http.MethodGet, "/organization/tree", false, (*V1).organizationTree},
		{"organization:query", "查询组织", http.MethodGet, "/organization/:id", false, (*V1).getOrganization},
		{"organization:add", "新增组织", http.MethodPost, "/organization", false, (*V1).createOrganization},
		{entity.OrgModify, _modifyOrgName, http.MethodPut, "/organization/:id", false, (*V1).updateOrganization},
		{entity.OrgModify, _modifyOrgName, http.MethodPost, "/organization/:id/logo", false, (*V1).reserve},
		{entity.OrgModify, _modifyOrgName, http.MethodPost, "/organization/:id/logo/confirm", false, (*V1).confirm},
		{entity.OrgModify, _modifyOrgName, http.MethodDelete, "/organization/:id/logo", false, (*V1).removeImage},
		{entity.OrgModify, _modifyOrgName, http.MethodPatch, "/organization/:id/status", false, (*V1).organizationStatus},
		{"organization:remove", "删除组织", http.MethodDelete, "/organization", true, (*V1).deleteOrganizations},
		{"permission:query", "查询API权限", http.MethodGet, "/permission", false, (*V1).listPermissions},
		{"permission:query", "查询API权限", http.MethodGet, "/permission/:id", false, (*V1).getPermission},
		{"role:query", "查询系统角色", http.MethodGet, "/role/permission-options", false, (*V1).permissionOptions},
		{"role:query", "查询系统角色", http.MethodGet, "/role", false, (*V1).listRoles},
		{"role:query", "查询系统角色", http.MethodGet, "/role/:id", false, (*V1).getRole},
		{"role:add", "新增系统角色", http.MethodPost, "/role", false, (*V1).createRole},
		{"role:modify", "修改系统角色", http.MethodPut, "/role/:id", false, (*V1).updateRole},
		{"role:remove", "删除系统角色", http.MethodDelete, "/role", false, (*V1).deleteRoles},
		{"user:query", "查询系统用户", http.MethodGet, "/user", false, (*V1).listUsers},
		{"user:query", "查询系统用户", http.MethodGet, "/user/:id", false, (*V1).getUser},
		{"user:add", "新增系统用户", http.MethodPost, "/user", false, (*V1).createUser},
		{"user:modify", "修改系统用户", http.MethodPut, "/user/:id", false, (*V1).updateUser},
		{"user:remove", "删除系统用户", http.MethodDelete, "/user", false, (*V1).deleteUsers},
		{"login-log:query", "查询登录日志", http.MethodGet, "/login-log", true, (*V1).listLoginLogs},
		{"login-log:remove", "删除登录日志", http.MethodDelete, "/login-log", true, (*V1).deleteLoginLogs},
	}
}

// Permissions groups the protected REST endpoints by their stable permission code.
func Permissions() []entity.Permission {
	var permissions []entity.Permission

	indexes := make(map[string]int)
	for _, route := range managementCatalog() {
		i, found := indexes[route.code]
		if !found {
			i = len(permissions)
			indexes[route.code] = i

			scope := entity.RoleScope
			if route.privileged {
				scope = entity.PrivilegedScope
			}

			permissions = append(permissions, entity.Permission{Code: route.code, Name: route.name, Scope: scope})
		}

		endpoint := entity.Endpoint{Action: "HTTP_" + route.method, Path: "/v1" + strings.NewReplacer(":id", "{id}", ":clientId", "{clientId}", ":providerId", "{providerId}", ":taskId", "{id}").Replace(route.path)}
		permissions[i].Endpoints = append(permissions[i].Endpoints, endpoint)
	}

	return permissions
}

func (r *V1) managementRoutes(group *gin.RouterGroup) {
	for _, route := range managementCatalog() {
		group.Handle(route.method, route.path, r.managementHandler(&route))
	}
}

type managementRequest struct {
	*entity.Access
	id int64
}

func (r *V1) managementHandler(route *managementRoute) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		a, ok := r.access(ctx, route.code, 0)
		if !ok {
			return
		}

		req := &managementRequest{Access: a}

		if param := ctx.Param("id"); param != "" {
			id, err := strconv.ParseInt(param, 10, 64)
			if err != nil || id <= 0 {
				r.failure(ctx, entity.ErrInvalidInput)

				return
			}

			req.id = id
		}

		route.handle(r, ctx, req)
	}
}

func (r *V1) access(ctx *gin.Context, permission string, target int64) (*entity.Access, bool) {
	uid, ok := middleware.UserIDFromContext(ctx)
	if !ok {
		r.failure(ctx, entity.ErrInvalidCredentials)

		return nil, false
	}

	actor := entity.Actor{ID: uid, OrganizationID: target, Permission: permission, Personal: permission == "" && target == 0}
	if raw := strings.TrimSpace(ctx.GetHeader("X-Organization-Id")); target == 0 && raw != "" {
		id, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || id <= 0 {
			r.failure(ctx, entity.ErrInvalidInput)

			return nil, false
		}

		actor.OrganizationID = id
	}

	a, err := r.rb.Authorize(ctx.Request.Context(), actor)
	if err != nil {
		r.failure(ctx, err)

		return nil, false
	}

	r.showAvatar(a.Account)

	for _, org := range a.Directory.Organizations {
		r.showLogo(org)
	}

	return a, true
}

func (r *V1) failure(ctx *gin.Context, err error) {
	r.l.Error(err)

	switch {
	case errors.Is(err, entity.ErrInvalidCredentials):
		problem.Abort(ctx, http.StatusUnauthorized, "unauthorized")
	case errors.Is(err, entity.ErrInvalidInput):
		problem.Abort(ctx, http.StatusBadRequest, "invalid request")
	case errors.Is(err, entity.ErrForbidden), errors.Is(err, entity.ErrDisabled):
		problem.Abort(ctx, http.StatusForbidden, "forbidden")
	case errors.Is(err, entity.ErrNotFound):
		problem.Abort(ctx, http.StatusNotFound, "not found")
	case errors.Is(err, entity.ErrOIDCUnavailable):
		problem.Abort(ctx, http.StatusServiceUnavailable, "identity provider unavailable")
	case errors.Is(err, entity.ErrUserAlreadyExists):
		problem.Abort(ctx, http.StatusConflict, "username already exists")
	case errors.Is(err, entity.ErrConflict):
		problem.Abort(ctx, http.StatusConflict, "conflict")
	default:
		problem.Abort(ctx, http.StatusInternalServerError, "internal server error")
	}
}

func (r *V1) filters(ctx *gin.Context) *entity.Query {
	var q request.Query
	if !r.bindQuery(ctx, &q) {
		return nil
	}

	return &entity.Query{Size: q.Size, Page: q.Page, Keyword: strings.TrimSpace(q.Keyword), Scope: q.Scope, Action: q.Action, Status: q.Status, Method: q.Method, From: q.From, To: q.To}
}

func (r *V1) result(ctx *gin.Context, value any, err error) {
	if err != nil {
		r.failure(ctx, err)

		return
	}

	if ctx.Request.Method == http.MethodPost {
		ctx.JSON(http.StatusCreated, value)

		return
	}

	ctx.JSON(http.StatusOK, value)
}

// @Summary Get my profile and permissions
// @Tags user
// @Security BearerAuth
// @Success 200 {object} response.Me
// @Failure 400,401,403,500 {object} problem.Detail
// @Router /me [get]
func (r *V1) me(ctx *gin.Context) {
	if a, ok := r.access(ctx, "", 0); ok {
		ctx.JSON(http.StatusOK, response.NewMe(a))
	}
}

// @Summary Select current organization
// @Tags user
// @Security BearerAuth
// @Param request body request.Switch true "Organization"
// @Success 200 {object} response.Me
// @Failure 400,401,403,500 {object} problem.Detail
// @Router /me/organization [post]
func (r *V1) switchOrganization(ctx *gin.Context) {
	var req request.Switch
	if !r.bind(ctx, &req) {
		return
	}

	if a, ok := r.access(ctx, "", req.ID); ok {
		ctx.JSON(http.StatusOK, response.NewMe(a))
	}
}

func trimmed(v *string) *string {
	if v == nil {
		return nil
	}

	text := strings.TrimSpace(*v)
	if text == "" {
		return nil
	}

	return &text
}

func accountFields(p *request.Profile) entity.Account {
	return entity.Account{Alias: trimmed(p.Alias), Profile: trimmed(p.Profile), Email: trimmed(p.Email)}
}

// @Summary Update personal profile
// @Tags user
// @Security BearerAuth
// @Param request body request.Profile true "Profile"
// @Success 200 {object} response.Me
// @Failure 400,401,403,409,500 {object} problem.Detail
// @Router /me [put]
func (r *V1) updateMe(ctx *gin.Context) {
	a, ok := r.access(ctx, "", 0)
	if !ok {
		return
	}

	var req request.Profile
	if !r.bind(ctx, &req) || !r.validClear(ctx, req.Avatar) {
		return
	}

	account, err := r.rb.Account(ctx.Request.Context(), a.Actor, &entity.AccountChange{Account: accountFields(&req), ClearAvatar: req.Avatar != nil})
	if err != nil {
		r.failure(ctx, err)

		return
	}

	r.showAvatar(account)
	a.Account = account
	ctx.JSON(http.StatusOK, response.NewMe(a))
}

func (r *V1) remove(ctx *gin.Context, m *managementRequest) {
	var req request.IDs
	if !r.bind(ctx, &req) {
		return
	}

	if err := r.rb.Remove(ctx.Request.Context(), m.Actor, req.IDs); err != nil {
		r.failure(ctx, err)

		return
	}

	ctx.Status(http.StatusNoContent)
}

func (r *V1) saveOrganization(ctx *gin.Context, m *managementRequest) {
	var req request.Organization
	if !r.bind(ctx, &req) || !r.validClear(ctx, req.Logo) {
		return
	}

	in := entity.OrganizationChange{ClearLogo: req.Logo != nil, ID: m.id, Name: req.Name, Code: req.Code, Status: statusOrDefault(req.Status), Move: req.ParentID != nil, ChangeDescription: req.Description != nil}
	if in.Move && (json.Unmarshal(req.ParentID, &in.ParentID) != nil || in.ParentID != nil && *in.ParentID <= 0) {
		r.failure(ctx, entity.ErrInvalidInput)

		return
	}

	if in.ChangeDescription && (json.Unmarshal(req.Description, &in.Description) != nil || r.v.Var(in.Description, "omitempty,max=512") != nil) {
		r.failure(ctx, entity.ErrInvalidInput)

		return
	}

	org, err := r.rb.Organization(ctx.Request.Context(), m.Actor, &in)
	r.showLogo(org)
	r.result(ctx, org, err)
}

func statusOrDefault(value string) string {
	if value == "" {
		return entity.Enabled
	}

	return value
}

func (r *V1) saveRole(ctx *gin.Context, m *managementRequest) {
	var req request.Role
	if !r.bind(ctx, &req) {
		return
	}

	if m.id != 0 && req.Status == "" {
		r.failure(ctx, entity.ErrInvalidInput)

		return
	}

	in := &entity.Role{ID: m.id, Name: req.Name, Code: req.Code, Description: trimmed(req.Description), OrganizationID: req.OrganizationID, Status: statusOrDefault(req.Status), PermissionIDs: req.PermissionIDs}
	role, err := r.rb.Role(ctx.Request.Context(), m.Actor, in)
	r.result(ctx, role, err)
}

func (r *V1) saveUser(ctx *gin.Context, m *managementRequest) {
	var req request.Account
	if !r.bind(ctx, &req) || !r.validClear(ctx, req.Avatar) {
		return
	}

	in := &entity.AccountChange{ClearAvatar: req.Avatar != nil, Account: accountFields(&req.Profile), Password: req.Password}

	in.ID, in.Username, in.Status, in.RoleIDs = m.id, req.Username, req.Status, req.RoleIDs
	if m.id == 0 {
		in.Status = statusOrDefault(req.Status)
	}

	user, err := r.rb.Account(ctx.Request.Context(), m.Actor, in)
	if err != nil {
		r.failure(ctx, err)

		return
	}

	r.showAvatar(user)
	r.result(ctx, response.NewAccount(m.Access, user), nil)
}

// @Summary 查询组织 (listOrganizations)
// @Tags organization
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param filters query request.Query false "Filters"
// @Success 200 {array} entity.Organization
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /organization [get]
func (r *V1) listOrganizations(ctx *gin.Context, m *managementRequest) {
	if q := r.filters(ctx); q != nil {
		ctx.JSON(http.StatusOK, m.VisibleOrganizations(q))
	}
}

// @Summary 查询组织 (organizationTree)
// @Tags organization
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Success 200 {array} response.TreeNode
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /organization/tree [get]
func (r *V1) organizationTree(ctx *gin.Context, m *managementRequest) {
	ctx.JSON(http.StatusOK, response.Tree(m.VisibleOrganizations(&entity.Query{})))
}

// @Summary 查询组织 (getOrganization)
// @Tags organization
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param id path int true "ID"
// @Success 200 {object} entity.Organization
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /organization/{id} [get]
func (r *V1) getOrganization(ctx *gin.Context, m *managementRequest) {
	for _, org := range m.VisibleOrganizations(&entity.Query{}) {
		if org.ID == m.id {
			ctx.JSON(http.StatusOK, org)

			return
		}
	}

	r.failure(ctx, entity.ErrNotFound)
}

// @Summary 新增组织 (createOrganization)
// @Tags organization
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param request body request.Organization true "Request"
// @Success 201 {object} entity.Organization
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /organization [post]
func (r *V1) createOrganization(ctx *gin.Context, m *managementRequest) {
	r.saveOrganization(ctx, m)
}

// @Summary 修改组织 (updateOrganization)
// @Tags organization
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param id path int true "ID"
// @Param request body request.Organization true "Request"
// @Success 200 {object} entity.Organization
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /organization/{id} [put]
func (r *V1) updateOrganization(ctx *gin.Context, m *managementRequest) {
	r.saveOrganization(ctx, m)
}

// @Summary 修改组织 (organizationStatus)
// @Tags organization
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param id path int true "ID"
// @Param request body request.Status true "Request"
// @Success 200 {object} entity.Organization
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /organization/{id}/status [patch]
func (r *V1) organizationStatus(ctx *gin.Context, m *managementRequest) {
	var req request.Status
	if !r.bind(ctx, &req) {
		return
	}

	org, err := r.rb.Organization(ctx.Request.Context(), m.Actor, &entity.OrganizationChange{ID: m.id, Status: req.Status, ChangeStatus: true})
	r.showLogo(org)
	r.result(ctx, org, err)
}

// @Summary 删除组织 (deleteOrganizations)
// @Tags organization
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param request body request.IDs true "Request"
// @Success 204
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /organization [delete]
func (r *V1) deleteOrganizations(ctx *gin.Context, m *managementRequest) {
	r.remove(ctx, m)
}

// @Summary 查询API权限 (listPermissions)
// @Tags permission
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param filters query request.Query false "Filters"
// @Success 200 {array} entity.Permission
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /permission [get]
func (r *V1) listPermissions(ctx *gin.Context, m *managementRequest) {
	if q := r.filters(ctx); q != nil {
		ctx.JSON(http.StatusOK, m.PermissionOptions(q, false))
	}
}

// @Summary 查询API权限 (getPermission)
// @Tags permission
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param id path int true "ID"
// @Success 200 {object} entity.Permission
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /permission/{id} [get]
func (r *V1) getPermission(ctx *gin.Context, m *managementRequest) {
	for _, p := range m.PermissionOptions(&entity.Query{}, false) {
		if p.ID == m.id {
			ctx.JSON(http.StatusOK, p)

			return
		}
	}

	r.failure(ctx, entity.ErrNotFound)
}

// @Summary 查询系统角色 (permissionOptions)
// @Tags role
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Success 200 {array} entity.Permission
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /role/permission-options [get]
func (r *V1) permissionOptions(ctx *gin.Context, m *managementRequest) {
	ctx.JSON(http.StatusOK, m.PermissionOptions(&entity.Query{}, true))
}

// @Summary 查询系统角色 (listRoles)
// @Tags role
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param filters query request.Query false "Filters"
// @Success 200 {object} entity.Page[response.Role]
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /role [get]
func (r *V1) listRoles(ctx *gin.Context, m *managementRequest) {
	if q := r.filters(ctx); q != nil {
		ctx.JSON(http.StatusOK, response.Roles(m.Access, q))
	}
}

// @Summary 查询系统角色 (getRole)
// @Tags role
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param id path int true "ID"
// @Success 200 {object} entity.Role
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /role/{id} [get]
func (r *V1) getRole(ctx *gin.Context, m *managementRequest) {
	role := m.Directory.Roles[m.id]
	if role == nil || role.OrganizationID != m.Current.ID {
		r.failure(ctx, entity.ErrNotFound)

		return
	}

	ctx.JSON(http.StatusOK, role)
}

// @Summary 新增系统角色 (createRole)
// @Tags role
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param request body request.Role true "Request"
// @Success 201 {object} entity.Role
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /role [post]
func (r *V1) createRole(ctx *gin.Context, m *managementRequest) {
	r.saveRole(ctx, m)
}

// @Summary 修改系统角色 (updateRole)
// @Tags role
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param id path int true "ID"
// @Param request body request.Role true "Request"
// @Success 200 {object} entity.Role
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /role/{id} [put]
func (r *V1) updateRole(ctx *gin.Context, m *managementRequest) {
	r.saveRole(ctx, m)
}

// @Summary 删除系统角色 (deleteRoles)
// @Tags role
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param request body request.IDs true "Request"
// @Success 204
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /role [delete]
func (r *V1) deleteRoles(ctx *gin.Context, m *managementRequest) {
	r.remove(ctx, m)
}

// @Summary 查询系统用户 (listUsers)
// @Tags user
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param filters query request.Query false "Filters"
// @Success 200 {object} entity.Page[response.Account]
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /user [get]
func (r *V1) listUsers(ctx *gin.Context, m *managementRequest) {
	q := r.filters(ctx)
	if q == nil {
		return
	}

	page, err := r.rb.Users(ctx.Request.Context(), m.Access, q)
	if err != nil {
		r.failure(ctx, err)

		return
	}

	users := make([]response.Account, len(page.Content))
	for i := range page.Content {
		r.showAvatar(&page.Content[i])
		users[i] = response.NewAccount(m.Access, &page.Content[i])
	}

	ctx.JSON(http.StatusOK, entity.Page[response.Account]{Content: users, Info: page.Info})
}

// @Summary 查询系统用户 (getUser)
// @Tags user
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param id path int true "ID"
// @Success 200 {object} response.Account
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /user/{id} [get]
func (r *V1) getUser(ctx *gin.Context, m *managementRequest) {
	user, err := r.rb.User(ctx.Request.Context(), m.Access, m.id)
	if err != nil {
		r.failure(ctx, err)

		return
	}

	r.showAvatar(user)
	ctx.JSON(http.StatusOK, response.NewAccount(m.Access, user))
}

// @Summary 新增系统用户 (createUser)
// @Tags user
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param request body request.Account true "Request"
// @Success 201 {object} response.Account
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /user [post]
func (r *V1) createUser(ctx *gin.Context, m *managementRequest) {
	r.saveUser(ctx, m)
}

// @Summary 修改系统用户 (updateUser)
// @Tags user
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param id path int true "ID"
// @Param request body request.Account true "Request"
// @Success 200 {object} response.Account
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /user/{id} [put]
func (r *V1) updateUser(ctx *gin.Context, m *managementRequest) {
	r.saveUser(ctx, m)
}

// @Summary 删除系统用户 (deleteUsers)
// @Tags user
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param request body request.IDs true "Request"
// @Success 204
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /user [delete]
func (r *V1) deleteUsers(ctx *gin.Context, m *managementRequest) {
	r.remove(ctx, m)
}

// @Summary 查询登录日志 (listLoginLogs)
// @Tags login-log
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param filters query request.Query false "Filters"
// @Success 200 {object} entity.Page[entity.LoginLog]
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /login-log [get]
func (r *V1) listLoginLogs(ctx *gin.Context, _ *managementRequest) {
	if q := r.filters(ctx); q != nil {
		page, err := r.rb.Logs(ctx.Request.Context(), q)
		r.result(ctx, page, err)
	}
}

// @Summary 删除登录日志 (deleteLoginLogs)
// @Tags login-log
// @Security BearerAuth
// @Param X-Organization-Id header int false "Current organization"
// @Param request body request.IDs true "Request"
// @Success 204
// @Failure 400,401,403,404,409 {object} problem.Detail
// @Router /login-log [delete]
func (r *V1) deleteLoginLogs(ctx *gin.Context, m *managementRequest) {
	r.remove(ctx, m)
}
