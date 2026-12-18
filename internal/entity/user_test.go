package entity_test

import (
	"encoding/json"
	"testing"

	"github.com/evrone/go-clean-template/internal/entity"
	gojson "github.com/goccy/go-json"
)

func TestUserIDsAreDecimalStrings(t *testing.T) {
	t.Parallel()

	const id = 9007199254740993 // Above the largest safe integer in JavaScript.

	for _, tc := range []struct {
		record any
		field  string
	}{
		{entity.User{ID: id}, "id"},
		{entity.Task{UserID: id}, "user_id"},
	} {
		for _, marshal := range []func(any) ([]byte, error){json.Marshal, gojson.Marshal} {
			data, err := marshal(tc.record)
			if err != nil {
				t.Fatalf("Marshal(%T) failed: %v", tc.record, err)
			}

			var fields map[string]any
			if err := json.Unmarshal(data, &fields); err != nil {
				t.Fatalf("Unmarshal(%T response) failed: %v", tc.record, err)
			}

			if got := fields[tc.field]; got != "9007199254740993" {
				t.Errorf("Marshal(%T).%s = %#v, want decimal string %q", tc.record, tc.field, got, "9007199254740993")
			}
		}
	}
}
