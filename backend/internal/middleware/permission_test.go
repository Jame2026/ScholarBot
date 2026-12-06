package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/kernel/authz"
)

func guarded(actor *Actor) *httptest.ResponseRecorder {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.GET("/x", func(c *gin.Context) {
		if actor != nil {
			SetActor(c, *actor)
		}
		c.Next()
	}, RequirePermission(authz.AuditRead), func(c *gin.Context) {
		c.Status(http.StatusNoContent)
	})
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/x", nil))
	return rec
}

func TestRequirePermissionWithoutActorIsUnauthorized(t *testing.T) {
	if rec := guarded(nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestRequirePermissionWithoutPermissionIsForbidden(t *testing.T) {
	actor := &Actor{UserID: 1, Permissions: authz.PermissionsFor([]string{authz.RoleSupport})}

	if rec := guarded(actor); rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", rec.Code)
	}
}

func TestRequirePermissionWithPermissionPasses(t *testing.T) {
	actor := &Actor{UserID: 1, Permissions: authz.PermissionsFor([]string{authz.RoleAdmin})}

	if rec := guarded(actor); rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}
}
