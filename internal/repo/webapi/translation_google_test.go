package webapi_test

import (
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"github.com/evrone/go-clean-template/internal/entity"
	"github.com/evrone/go-clean-template/internal/repo/webapi"
)

func TestTranslateUsesProxy(t *testing.T) {
	t.Parallel()

	var called atomic.Bool

	proxy := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called.Store(true)

		if r.Method != http.MethodConnect || r.Host != "translate.google.com:443" {
			t.Errorf("Translate proxy request = %s %s, want CONNECT translate.google.com:443", r.Method, r.Host)
		}

		w.WriteHeader(http.StatusBadGateway)
	}))
	defer proxy.Close()

	_, err := webapi.New(proxy.URL).Translate(t.Context(), entity.Translation{Source: "auto", Destination: "en", Original: "hola"})
	if !called.Load() {
		t.Error("Translate(hola) made no proxy request, want CONNECT")
	}

	if err == nil {
		t.Error("Translate(hola) succeeded, want proxy failure")
	}
}
