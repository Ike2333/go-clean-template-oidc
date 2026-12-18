package v1

import (
	"net/http"
	"strings"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/gin-gonic/gin"
)

type managementRoute struct {
	code, name, method, path string
	privileged               bool
	handle                   func(*V1, *gin.Context)
}

func managementCatalog() []managementRoute {
	return []managementRoute{
		{"organization:query", "查询组织", http.MethodGet, "/organization", false, (*V1).denyManagement},
		{"organization:query", "查询组织", http.MethodGet, "/organization/tree", false, (*V1).denyManagement},
		{"organization:query", "查询组织", http.MethodGet, "/organization/:id", false, (*V1).denyManagement},
		{"organization:add", "新增组织", http.MethodPost, "/organization", false, (*V1).denyManagement},
		{"organization:modify", "修改组织", http.MethodPut, "/organization/:id", false, (*V1).denyManagement},
		{"organization:modify", "修改组织", http.MethodPatch, "/organization/:id/status", false, (*V1).denyManagement},
		{"organization:remove", "删除组织", http.MethodDelete, "/organization", true, (*V1).denyManagement},
		{"permission:query", "查询API权限", http.MethodGet, "/permission", false, (*V1).denyManagement},
		{"permission:query", "查询API权限", http.MethodGet, "/permission/:id", false, (*V1).denyManagement},
		{"role:query", "查询系统角色", http.MethodGet, "/role/permission-options", false, (*V1).denyManagement},
		{"role:query", "查询系统角色", http.MethodGet, "/role", false, (*V1).denyManagement},
		{"role:query", "查询系统角色", http.MethodGet, "/role/:id", false, (*V1).denyManagement},
		{"role:add", "新增系统角色", http.MethodPost, "/role", false, (*V1).denyManagement},
		{"role:modify", "修改系统角色", http.MethodPut, "/role/:id", false, (*V1).denyManagement},
		{"role:remove", "删除系统角色", http.MethodDelete, "/role", false, (*V1).denyManagement},
		{"user:query", "查询系统用户", http.MethodGet, "/user", false, (*V1).denyManagement},
		{"user:query", "查询系统用户", http.MethodGet, "/user/:id", false, (*V1).denyManagement},
		{"user:add", "新增系统用户", http.MethodPost, "/user", false, (*V1).denyManagement},
		{"user:modify", "修改系统用户", http.MethodPut, "/user/:id", false, (*V1).denyManagement},
		{"user:remove", "删除系统用户", http.MethodDelete, "/user", false, (*V1).denyManagement},
		{"login-log:query", "查询登录日志", http.MethodGet, "/login-log", true, (*V1).denyManagement},
		{"login-log:remove", "删除登录日志", http.MethodDelete, "/login-log", true, (*V1).denyManagement},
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

		endpoint := entity.Endpoint{Action: "HTTP_" + route.method, Path: "/v1" + strings.ReplaceAll(route.path, ":id", "{id}")}
		permissions[i].Endpoints = append(permissions[i].Endpoints, endpoint)
	}

	return permissions
}

func (r *V1) managementRoutes(group *gin.RouterGroup) {
	for _, route := range managementCatalog() {
		group.Handle(route.method, route.path, func(ctx *gin.Context) { route.handle(r, ctx) })
	}
}

func (*V1) denyManagement(ctx *gin.Context) {
	errorResponse(ctx, http.StatusForbidden, "forbidden")
}
