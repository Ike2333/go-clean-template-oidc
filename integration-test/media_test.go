package integration_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image"
	"image/jpeg"
	"io"
	"net/http"
	"testing"
)

type uploadTicket struct {
	URL     string            `json:"uploadUrl"`
	Key     string            `json:"objectKey"`
	Headers map[string]string `json:"headers"`
}

func mediaRequest(t *testing.T, method, url string, headers map[string]string, body []byte, want int) []byte {
	t.Helper()

	req, err := http.NewRequestWithContext(t.Context(), method, httpURL+url, bytes.NewReader(body))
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
		t.Fatalf("%s %s = %d, want %d", method, url, resp.StatusCode, want)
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

	mediaRequest(t, http.MethodPut, ticket.URL, nil, img.Bytes(), http.StatusForbidden)
	mediaRequest(t, http.MethodPut, ticket.URL, ticket.Headers, img.Bytes(), http.StatusNoContent)
	mediaRequest(t, http.MethodPut, ticket.URL, ticket.Headers, img.Bytes(), http.StatusForbidden)
	mediaRequest(t, http.MethodGet, ticket.URL, nil, nil, http.StatusNotFound)
	confirmation := fmt.Appendf(nil, `{"objectKey":%q}`, ticket.Key)
	mediaRequest(t, http.MethodPost, avatar+"/confirm", headers, confirmation, http.StatusNoContent)

	got := mediaRequest(t, http.MethodGet, ticket.URL, nil, nil, http.StatusOK)
	if !bytes.Equal(got, img.Bytes()) {
		t.Fatal("published avatar differs from upload")
	}

	mediaRequest(t, http.MethodDelete, avatar, headers, nil, http.StatusNoContent)
	mediaRequest(t, http.MethodGet, ticket.URL, nil, nil, http.StatusNotFound)
}
