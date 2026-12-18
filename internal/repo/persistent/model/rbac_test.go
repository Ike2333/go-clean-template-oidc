package model_test

import (
	"slices"
	"sync"
	"testing"

	"github.com/evrone/go-clean-template/internal/repo/persistent/model"
	"gorm.io/gorm/schema"
)

func rbacTables(t *testing.T) map[string]*schema.Schema {
	t.Helper()

	var cache sync.Map

	tables := make(map[string]*schema.Schema)

	for _, record := range model.All() {
		table, err := schema.Parse(record, &cache, schema.NamingStrategy{})
		if err != nil {
			t.Fatalf("schema.Parse(%T) failed: %v", record, err)
		}

		tables[table.Table] = table
	}

	for _, name := range []string{"api_permission", "sys_organization", "sys_role", "sys_user"} {
		if tables[name] == nil {
			t.Fatalf("model.All() missing table %q", name)
		}
	}

	return tables
}

func TestSysUserBio(t *testing.T) {
	t.Parallel()

	user := rbacTables(t)["sys_user"]
	if bio := user.LookUpField("Bio"); bio == nil || bio.DBName != "bio" || bio.Size != 512 {
		t.Errorf("sys_user.LookUpField(Bio) = %v, want bio varchar(512)", bio)
	}

	if field := user.LookUpField("profile"); field != nil {
		t.Errorf("sys_user.LookUpField(profile) = %v, want no column", field)
	}
}

func TestSysUserIdentity(t *testing.T) {
	t.Parallel()

	tables := rbacTables(t)
	user := tables["sys_user"]

	if tables["users"] != nil {
		t.Error("model.All() still registers the legacy users table")
	}

	if id := user.PrimaryFields[0]; id.DataType != schema.Int || id.Size != 64 || !id.AutoIncrement {
		t.Errorf("sys_user primary key = %v, want auto-incrementing int64", id)
	}

	if idx := user.LookIndex("Email"); idx == nil || idx.Class != "UNIQUE" {
		t.Errorf("sys_user.LookIndex(Email) = %v, want unique index for login", idx)
	}
}

func TestSysUserOwnership(t *testing.T) {
	t.Parallel()

	tables := rbacTables(t)
	user := tables["sys_user"]

	for _, name := range []string{"tasks", "history"} {
		if tables[name] == nil {
			t.Fatalf("model.All() missing table %q", name)
		}

		rel := tables[name].Relationships.Relations["User"]
		if rel == nil || rel.FieldSchema != user || rel.Type != schema.BelongsTo {
			t.Fatalf("%s.User = %v, want belongs-to sys_user", name, rel)
		}

		fk := rel.References[0].ForeignKey
		if fk.DBName != "user_id" || fk.FieldType != user.PrimaryFields[0].FieldType || !fk.NotNull {
			t.Errorf("%s.User foreign key = %v, want non-null int64 user_id", name, fk)
		}
	}
}

func TestRBACOrganizationScope(t *testing.T) {
	t.Parallel()

	tables := rbacTables(t)
	org := tables["sys_organization"]

	for _, tc := range []struct {
		table, field, column string
		required, updatable  bool
	}{
		{"sys_organization", "Parent", "parent_id", false, true},
		{"sys_role", "Organization", "organization_id", true, false},
	} {
		rel := tables[tc.table].Relationships.Relations[tc.field]
		if rel == nil || rel.Type != schema.BelongsTo || rel.FieldSchema != org {
			t.Fatalf("%s.%s = %v, want belongs-to sys_organization", tc.table, tc.field, rel)
		}

		fk := rel.References[0].ForeignKey
		if fk.DBName != tc.column || fk.NotNull != tc.required || fk.Updatable != tc.updatable {
			t.Errorf("%s.%s = %s (required %t, updatable %t), want %s (required %t, updatable %t)",
				tc.table, tc.field, fk.DBName, fk.NotNull, fk.Updatable, tc.column, tc.required, tc.updatable)
		}
	}
}

func TestRBACJoinTables(t *testing.T) {
	t.Parallel()

	tables := rbacTables(t)

	for _, tc := range []struct {
		table, field, join string
		keys               []string
	}{
		{"sys_user", "Roles", "user_roles", []string{"user_id", "role_id"}},
		{"sys_role", "Permissions", "role_permissions", []string{"role_id", "permission_id"}},
	} {
		rel := tables[tc.table].Relationships.Relations[tc.field]
		if rel == nil || rel.JoinTable == nil {
			t.Errorf("schema.Parse(%s) missing join table for %s", tc.table, tc.field)

			continue
		}

		join := rel.JoinTable
		if join.Table != tc.join || !slices.Equal(join.PrimaryFieldDBNames, tc.keys) {
			t.Errorf("%s.%s joins via %s%v, want %s%v", tc.table, tc.field, join.Table, join.PrimaryFieldDBNames, tc.join, tc.keys)
		}

		for _, ref := range join.Relationships.Relations {
			if fk := ref.ParseConstraint(); fk == nil || fk.OnDelete != "RESTRICT" {
				t.Errorf("%s.%s constraint = %v, want ON DELETE RESTRICT", join.Table, ref.Name, fk)
			}
		}
	}
}
