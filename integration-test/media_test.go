package integration_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image"
	"image/jpeg"
	"io"
	"net/http"
	"net/url"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

type uploadTicket struct {
	URL     string            `json:"uploadUrl"`
	Key     string            `json:"objectKey"`
	Headers map[string]string `json:"headers"`
}

func mediaRequest(t *testing.T, method, targetURL string, headers map[string]string, body []byte, want int) []byte {
	t.Helper()

	if strings.HasPrefix(targetURL, "/") {
		targetURL = httpURL + targetURL
	}

	req, err := http.NewRequestWithContext(t.Context(), method, targetURL, bytes.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}

	for k, v := range headers {
		req.Header.Set(k, v)
	}

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != want {
		t.Fatalf("%s %s = %d, want %d", method, req.URL.Path, resp.StatusCode, want)
	}

	data, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}

	return data
}

func TestAvatarLifecycle(t *testing.T) {
	const avatar = "/v1/me/avatar"

	headers := map[string]string{"Authorization": "Bearer " + registerAndLogin(t), "Content-Type": "application/json"}

	var img bytes.Buffer
	if err := jpeg.Encode(&img, image.NewGray(image.Rect(0, 0, 1, 1)), nil); err != nil {
		t.Fatal(err)
	}

	meta := fmt.Appendf(nil, `{"contentType":"image/jpeg","size":%d}`, img.Len())
	data := mediaRequest(t, http.MethodPost, avatar+"/presign", headers, meta, http.StatusOK)

	var ticket uploadTicket
	if err := json.Unmarshal(data, &ticket); err != nil {
		t.Fatal(err)
	}

	signed, err := url.Parse(ticket.URL)
	require.NoError(t, err)
	require.Equal(t, "https", signed.Scheme)
	require.Equal(t, "AWS4-HMAC-SHA256", signed.Query().Get("X-Amz-Algorithm"))
	require.Equal(t, "content-length;content-type;host;if-none-match", signed.Query().Get("X-Amz-SignedHeaders"))
	require.Equal(t, "*", ticket.Headers["If-None-Match"])
	confirmation := fmt.Appendf(nil, `{"objectKey":%q}`, ticket.Key)
	mediaRequest(t, http.MethodPost, avatar+"/confirm", headers, confirmation, http.StatusConflict)
	mediaRequest(t, http.MethodPut, ticket.URL, ticket.Headers, img.Bytes()[:img.Len()-1], http.StatusForbidden)
	mediaRequest(t, http.MethodPut, ticket.URL, ticket.Headers, img.Bytes(), http.StatusOK)
	mediaRequest(t, http.MethodPut, ticket.URL, ticket.Headers, img.Bytes(), http.StatusPreconditionFailed)
	mediaRequest(t, http.MethodPost, avatar+"/confirm", headers, confirmation, http.StatusNoContent)
	mediaRequest(t, http.MethodPost, avatar+"/confirm", headers, confirmation, http.StatusNoContent)
	public := avatarURL(t, headers)
	signed.RawQuery = ""
	require.Equal(t, signed.String(), public)
	require.Equal(t, img.Bytes(), mediaRequest(t, http.MethodGet, public, nil, nil, http.StatusOK))
	mediaRequest(t, http.MethodDelete, avatar, headers, nil, http.StatusNoContent)
	require.Empty(t, avatarURL(t, headers))
	mediaRequest(t, http.MethodPost, avatar+"/confirm", headers, confirmation, http.StatusConflict)
}

func avatarURL(t *testing.T, headers map[string]string) string {
	t.Helper()

	var me struct {
		Avatar string `json:"avatar"`
	}

	data := mediaRequest(t, http.MethodGet, "/v1/me", headers, nil, http.StatusOK)
	require.NoError(t, json.Unmarshal(data, &me))

	return me.Avatar
}
