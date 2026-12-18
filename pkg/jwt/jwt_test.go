package jwt_test

import (
	"testing"
	"time"

	"github.com/evrone/go-clean-template/pkg/jwt"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestJWT_GenerateAndParse(t *testing.T) {
	t.Parallel()

	j := jwt.New("test-secret", time.Hour)

	token, err := j.GenerateToken("user-123")
	require.NoError(t, err)
	assert.NotEmpty(t, token)

	userID, err := j.ParseToken(token)
	require.NoError(t, err)
	assert.Equal(t, "user-123", userID)
}

func TestJWT_ParseToken_Invalid(t *testing.T) {
	t.Parallel()

	j := jwt.New("test-secret", time.Hour)

	_, err := j.ParseToken("invalid-token")
	require.Error(t, err)
}

func TestParseUserID(t *testing.T) {
	t.Parallel()

	manager := jwt.New("test-secret", time.Hour)

	for _, tc := range []struct {
		subject string
		want    int64
	}{
		{"123", 123},
		{"9223372036854775807", 9223372036854775807},
		{"9223372036854775808", 0},
		{"550e8400-e29b-41d4-a716-446655440000", 0},
		{"", 0},
		{"0", 0},
		{"-1", 0},
		{"01", 0},
	} {
		token, err := manager.GenerateToken(tc.subject)
		if err != nil {
			t.Fatalf("GenerateToken(%q) failed: %v", tc.subject, err)
		}

		got, err := manager.ParseUserID(token)
		if got != tc.want || (err != nil) != (tc.want == 0) {
			t.Errorf("ParseUserID(subject %q) = (%d, %v), want ID %d, error %t", tc.subject, got, err, tc.want, tc.want == 0)
		}
	}
}

func TestJWT_ParseToken_WrongSecret(t *testing.T) {
	t.Parallel()

	j1 := jwt.New("secret-1", time.Hour)
	j2 := jwt.New("secret-2", time.Hour)

	token, err := j1.GenerateToken("user-123")
	require.NoError(t, err)

	_, err = j2.ParseToken(token)
	require.Error(t, err)
}

func TestJWT_ParseToken_Expired(t *testing.T) {
	t.Parallel()

	j := jwt.New("test-secret", -time.Hour)

	token, err := j.GenerateToken("user-123")
	require.NoError(t, err)

	_, err = j.ParseToken(token)
	require.Error(t, err)
}
