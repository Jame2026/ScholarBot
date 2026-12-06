package controllers

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func docsRouter(specPath string) *gin.Engine {
	gin.SetMode(gin.TestMode)
	docs := NewDocsController(specPath, nil)
	router := gin.New()
	router.GET("/docs", docs.Page)
	router.GET("/docs/openapi.yaml", docs.Spec)
	return router
}

func get(router *gin.Engine, path string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, path, nil))
	return rec
}

func TestDocsPageLoadsSpec(t *testing.T) {
	rec := get(docsRouter("unused"), "/docs")

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), `url: "/docs/openapi.yaml"`) {
		t.Fatal("page does not point Swagger UI at /docs/openapi.yaml")
	}
}

func TestDocsSpecServesFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "openapi.yaml")
	if err := os.WriteFile(path, []byte("openapi: 3.1.0\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	rec := get(docsRouter(path), "/docs/openapi.yaml")

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if got := rec.Header().Get("Content-Type"); !strings.HasPrefix(got, "application/yaml") {
		t.Fatalf("content type = %q, want application/yaml", got)
	}
	if rec.Body.String() != "openapi: 3.1.0\n" {
		t.Fatalf("body = %q", rec.Body.String())
	}
}

func TestDocsSpecMissingFileIsNotFound(t *testing.T) {
	rec := get(docsRouter(filepath.Join(t.TempDir(), "missing.yaml")), "/docs/openapi.yaml")

	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", rec.Code)
	}
}
