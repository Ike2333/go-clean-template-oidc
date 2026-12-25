package integration_test

import (
	"bytes"
	"context"
	"net/http"
	"os"
	"strconv"
	"testing"

	protov1 "github.com/evrone/go-clean-template/docs/proto/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

func requireExternalTranslation(t *testing.T) {
	t.Helper()

	if skip, err := strconv.ParseBool(os.Getenv("SKIP_EXTERNAL_TRANSLATION")); err == nil && skip {
		t.Skip("skipping live Google Translate test (SKIP_EXTERNAL_TRANSLATION=true)")
	}
}

// HTTP POST: /v1/translation/do-translate.
func TestHTTPDoTranslateV1(t *testing.T) {
	token := registerAndLogin(t)
	grantWorkspace(t)

	tests := []struct {
		description string
		body        string
		expected    int
		external    bool
	}{
		{
			description: "DoTranslate Success auto",
			body: `{
				"destination": "en",
				"original": "текст для перевода",
				"source": "auto"
			}`,
			expected: http.StatusOK,
			external: true,
		},
		{
			description: "DoTranslate Success ru",
			body: `{
				"destination": "en",
				"original": "Текст для перевода",
				"source": "ru"
			}`,
			expected: http.StatusOK,
			external: true,
		},
		{
			description: "DoTranslate Fail",
			body: `{
				"destination": "en",
				"original": "текст для перевода"
			}`,
			expected: http.StatusBadRequest,
		},
	}

	for _, tt := range tests {
		t.Run(tt.description, func(t *testing.T) {
			if tt.external {
				requireExternalTranslation(t)
			}

			url := basePathV1 + "/translation/do-translate"
			ctx, cancel := context.WithTimeout(t.Context(), requestTimeout)

			defer cancel()

			resp, err := doAuthenticatedRequest(ctx, http.MethodPost, url, bytes.NewBufferString(tt.body), token)
			if err != nil {
				t.Fatalf("Failed to send request: %v", err)
			}

			defer resp.Body.Close()

			if resp.StatusCode != tt.expected {
				t.Errorf("Expected status %d, got %d", tt.expected, resp.StatusCode)
			}
		})
	}
}

// HTTP GET: /v1/translation/history.
func TestHTTPHistoryV1(t *testing.T) {
	requireExternalTranslation(t)

	token := registerAndLogin(t)
	grantWorkspace(t)

	// First create a translation so history is non-empty.
	translateURL := basePathV1 + "/translation/do-translate"
	translateBody := `{
		"destination": "en",
		"original": "текст для перевода",
		"source": "auto"
	}`

	ctx, cancel := context.WithTimeout(t.Context(), requestTimeout)
	defer cancel()

	resp, err := doAuthenticatedRequest(ctx, http.MethodPost, translateURL, bytes.NewBufferString(translateBody), token)
	if err != nil {
		t.Fatalf("Failed to create translation: %v", err)
	}

	resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("Expected status %d for translation, got %d", http.StatusOK, resp.StatusCode)
	}

	for _, tt := range []struct {
		query string
		want  int
	}{
		{query: "", want: 1},
		{query: "?limit=1&offset=1", want: 0},
		{query: "?limit=invalid&offset=1", want: 0},
	} {
		t.Run("history"+tt.query, func(t *testing.T) {
			checkHistoryPage(t, token, tt.query, tt.want)
		})
	}
}

func checkHistoryPage(t *testing.T, token, query string, want int) {
	t.Helper()

	historyURL := basePathV1 + "/translation/history" + query

	ctx, cancel := context.WithTimeout(t.Context(), requestTimeout)
	defer cancel()

	resp, err := doAuthenticatedRequest(ctx, http.MethodGet, historyURL, http.NoBody, token)
	if err != nil {
		t.Fatalf("Failed to send request: %v", err)
	}

	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Errorf("Expected status %d, got %d", http.StatusOK, resp.StatusCode)
	}

	type historyBody struct {
		History []struct{} `json:"history"`
		Total   int        `json:"total"`
	}

	body := parseJSON[historyBody](t, resp)

	if body.History == nil || len(body.History) != want || body.Total != 1 {
		t.Errorf("GET %s = %+v, want %d entries and total 1", historyURL, body, want)
	}
}

// gRPC Client V1: GetHistory.
func TestGRPCTranslationV1(t *testing.T) {
	token := registerAndLoginGRPC(t)
	grantWorkspace(t)

	grpcConn, err := grpc.NewClient(grpcURL, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		t.Fatal("gRPC Client - init error - grpc.NewClient", err)
	}

	defer func() {
		if cerr := grpcConn.Close(); cerr != nil {
			t.Fatal("gRPC Client - shutdown error - grpcConn.Close", cerr)
		}
	}()

	translationClient := protov1.NewTranslationClient(grpcConn)

	for range requests {
		_, err = translationClient.GetHistory(grpcAuthCtx(t, token), &protov1.GetHistoryRequest{})
		if err != nil {
			t.Fatal("gRPC Client - remote call error - translationClient.GetHistory", err)
		}
	}
}
