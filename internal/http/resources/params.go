package resources

import (
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/support/pagination"
)

// itoa formats an integer identifier. Kept as a tiny helper so every resource
// file renders ids identically.
func itoa(id int64) string { return strconv.FormatInt(id, 10) }

// QueryInt reads an integer query parameter, returning def when absent or
// malformed. List screens must never fail because of a bad page number.
func QueryInt(c *gin.Context, key string, def int) int {
	raw := strings.TrimSpace(c.Query(key))
	if raw == "" {
		return def
	}
	value, err := strconv.Atoi(raw)
	if err != nil {
		return def
	}
	return value
}

// Pagination reads page/per_page and clamps them to the supported range.
func Pagination(c *gin.Context) pagination.Params {
	return pagination.New(
		QueryInt(c, "page", 1),
		QueryInt(c, "per_page", pagination.DefaultPerPage),
	)
}

// QueryCSV reads a comma-separated query parameter as a slice.
func QueryCSV(c *gin.Context, key string) []string {
	raw := strings.TrimSpace(c.Query(key))
	if raw == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		if trimmed := strings.TrimSpace(part); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

// ParamPublicID reads a path parameter and rejects obviously invalid values
// before they reach a repository.
func ParamPublicID(c *gin.Context, name string) (string, bool) {
	value := strings.TrimSpace(c.Param(name))
	if value == "" || len(value) > 64 {
		return "", false
	}
	return value, true
}

// IdempotencyKey returns the Idempotency-Key header for retryable mutations
// (orders, payments) as required by CONVENTIONS.md §5.
func IdempotencyKey(c *gin.Context) string {
	return strings.TrimSpace(c.GetHeader("Idempotency-Key"))
}

// BoolQuery reads a boolean query parameter.
func BoolQuery(c *gin.Context, key string, def bool) bool {
	raw := strings.TrimSpace(c.Query(key))
	if raw == "" {
		return def
	}
	value, err := strconv.ParseBool(raw)
	if err != nil {
		return def
	}
	return value
}
