package integration_test

import (
	"net/http"
	"strings"
	"testing"
)

func sessionRequest(t *testing.T, path, body, cookie string, want int) *http.Cookie {
	t.Helper()

	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, basePathV1+"/auth/"+path, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}

	req.Header.Set("Content-Type", "application/json")

	if cookie != "" {
		req.Header.Set("Cookie", "refresh_token="+cookie)
	}

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != want {
		t.Fatalf("POST auth/%s = %d, want %d", path, resp.StatusCode, want)
	}

	if want != http.StatusOK {
		return nil
	}

	return checkRefreshCookie(t, resp, path)
}

func checkRefreshCookie(t *testing.T, resp *http.Response, path string) *http.Cookie {
	t.Helper()

	cookies := resp.Cookies()
	if len(cookies) != 1 || !cookies[0].HttpOnly || !cookies[0].Secure || cookies[0].SameSite != http.SameSiteStrictMode || cookies[0].Path != "/v1/auth" {
		t.Fatalf("POST auth/%s returned %d cookies, want one restricted refresh cookie", path, len(cookies))
	}

	return cookies[0]
}

func TestSessionRotation(t *testing.T) {
	body := `{"username":"session-test","email":"session@example.com","password":"session-pass"}`
	sessionRequest(t, "register", body, "", http.StatusCreated)
	first := sessionRequest(t, "login", body, "", http.StatusOK)
	other := sessionRequest(t, "login", body, "", http.StatusOK)

	second := sessionRequest(t, "refresh", "", first.Value, http.StatusOK)
	if first.Value == second.Value {
		t.Fatal("refresh reused cookie, want a new credential")
	}

	sessionRequest(t, "refresh", "", first.Value, http.StatusUnauthorized)
	sessionRequest(t, "refresh", "", second.Value, http.StatusUnauthorized)
	sessionRequest(t, "logout", "", other.Value, http.StatusNoContent)
	sessionRequest(t, "refresh", "", other.Value, http.StatusUnauthorized)
}
