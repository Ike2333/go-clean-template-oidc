package v1_test

import (
	"testing"

	v1 "github.com/evrone/go-clean-template/internal/controller/restapi/v1"
	"github.com/evrone/go-clean-template/internal/entity"
)

func TestPermissionCatalog(t *testing.T) {
	t.Parallel()

	seen := make(map[entity.Endpoint]string)

	for _, p := range v1.Permissions() {
		for _, ep := range p.Endpoints {
			if previous, exists := seen[ep]; exists {
				t.Errorf("Permissions(%v) = %s and %s, want one code", ep, previous, p.Code)
			}

			seen[ep] = p.Code
		}
	}

	for endpoint, want := range map[entity.Endpoint]string{
		{Action: "HTTP_POST", Path: "/v1/tasks/"}:                    "task:add",
		{Action: "HTTP_GET", Path: "/v1/tasks/"}:                     "task:list",
		{Action: "HTTP_GET", Path: "/v1/tasks/{id}"}:                 "task:detail",
		{Action: "HTTP_PUT", Path: "/v1/tasks/{id}"}:                 "task:modify",
		{Action: "HTTP_PATCH", Path: "/v1/tasks/{id}/status"}:        "task:transition",
		{Action: "HTTP_DELETE", Path: "/v1/tasks/{id}"}:              "task:remove",
		{Action: "HTTP_POST", Path: "/v1/translation/do-translate"}:  "translation:translate",
		{Action: "HTTP_GET", Path: "/v1/translation/history"}:        "translation:history",
		{Action: "HTTP_GET", Path: "/v1/user/{id}"}:                  "user:query",
		{Action: "HTTP_GET", Path: "/v1/role/permission-options"}:    "role:query",
		{Action: "HTTP_PATCH", Path: "/v1/organization/{id}/status"}: "organization:modify",
		{Action: "HTTP_DELETE", Path: "/v1/organization"}:            "organization:remove",
		{Action: "HTTP_GET", Path: "/v1/permission"}:                 "permission:query",
	} {
		if got := seen[endpoint]; got != want {
			t.Errorf("Permissions(%v) = %q, want %q", endpoint, got, want)
		}
	}
}
