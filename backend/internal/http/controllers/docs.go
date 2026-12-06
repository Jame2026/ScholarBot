package controllers

import (
	"log/slog"
	"net/http"
	"os"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/resources"
	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// DocsController serves Swagger UI over the OpenAPI spec. Mounted only in local.
type DocsController struct {
	specPath string
	log      *slog.Logger
}

// NewDocsController builds the controller for the spec file at specPath.
func NewDocsController(specPath string, log *slog.Logger) *DocsController {
	if log == nil {
		log = slog.Default()
	}
	return &DocsController{specPath: specPath, log: log}
}

// Page handles GET /docs.
func (h *DocsController) Page(c *gin.Context) {
	c.Data(http.StatusOK, "text/html; charset=utf-8", []byte(swaggerPage))
}

// Spec handles GET /docs/openapi.yaml. Read per request so spec edits show on reload.
func (h *DocsController) Spec(c *gin.Context) {
	spec, err := os.ReadFile(h.specPath)
	if err != nil {
		resources.Fail(c, h.log, apperrors.NotFound("openapi spec not found at %s", h.specPath).WithCause(err))
		return
	}
	c.Data(http.StatusOK, "application/yaml; charset=utf-8", spec)
}

const swaggerPage = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ScholarBot API Docs</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui.css">
</head>
<body>
<div id="swagger-ui"></div>
<script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
<script>
window.ui = SwaggerUIBundle({
  url: "/docs/openapi.yaml",
  dom_id: "#swagger-ui",
  deepLinking: true,
  persistAuthorization: true
});
</script>
</body>
</html>`
