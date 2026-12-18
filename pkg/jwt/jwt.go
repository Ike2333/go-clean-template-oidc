package jwt

import (
	"errors"
	"fmt"
	"strconv"
	"time"

	jwtlib "github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// ErrUnexpectedSigningMethod is returned when the JWT signing method is not expected.
var ErrUnexpectedSigningMethod = errors.New("unexpected signing method")

// Manager handles JWT token generation and parsing.
type Manager struct {
	secret   string
	duration time.Duration
}

// New -.
func New(secret string, duration time.Duration) *Manager {
	return &Manager{
		secret:   secret,
		duration: duration,
	}
}

// GenerateToken creates a new JWT token for the given user ID.
func (m *Manager) GenerateToken(userID string) (string, error) {
	return m.Issue(userID, uuid.NewString())
}
func (m *Manager) Lifetime() time.Duration { return m.duration }
func (m *Manager) Issue(userID, id string) (string, error) {
	token := jwtlib.NewWithClaims(jwtlib.SigningMethodHS256, jwtlib.RegisteredClaims{
		Subject:   userID,
		ID:        id,
		IssuedAt:  jwtlib.NewNumericDate(time.Now()),
		ExpiresAt: jwtlib.NewNumericDate(time.Now().Add(m.duration)),
	})

	tokenString, err := token.SignedString([]byte(m.secret))
	if err != nil {
		return "", fmt.Errorf("jwt - GenerateToken - token.SignedString: %w", err)
	}

	return tokenString, nil
}

// ParseToken validates a JWT token and returns the user ID.
func (m *Manager) ParseToken(tokenString string) (string, error) {
	claims, err := m.claims(tokenString)

	return claims.Subject, err
}

func (m *Manager) claims(raw string) (jwtlib.RegisteredClaims, error) {
	var claims jwtlib.RegisteredClaims

	_, err := jwtlib.ParseWithClaims(raw, &claims, func(token *jwtlib.Token) (any, error) {
		if token.Method != jwtlib.SigningMethodHS256 {
			return nil, ErrUnexpectedSigningMethod
		}

		return []byte(m.secret), nil
	}, jwtlib.WithExpirationRequired())
	if err != nil {
		return jwtlib.RegisteredClaims{}, fmt.Errorf("jwt - claims: %w", err)
	}

	return claims, nil
}

func (m *Manager) ParseUserID(raw string) (int64, error) {
	id, _, err := m.Session(raw)

	return id, err
}

func (m *Manager) Session(raw string) (userID int64, sessionID string, parseErr error) {
	claims, err := m.claims(raw)
	if err != nil {
		return 0, "", err
	}

	id, err := strconv.ParseInt(claims.Subject, 10, 64)
	if err != nil || id <= 0 || strconv.FormatInt(id, 10) != claims.Subject || claims.ID == "" {
		return 0, "", jwtlib.ErrTokenInvalidSubject
	}

	return id, claims.ID, nil
}
