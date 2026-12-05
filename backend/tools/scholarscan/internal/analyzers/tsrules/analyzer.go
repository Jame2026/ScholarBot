// Package tsrules implements the L2 checks over the Next.js / TypeScript frontend.
//
// These checks enforce FRONTEND_ARCHITECTURE.md and the frontend half of
// CODE_SCAN.md §7.5. They read source text rather than building a TypeScript AST: the
// patterns are syntactically distinctive (a JSX attribute, an import specifier, a
// storage call), and a text matcher cannot be defeated by a parse error in an
// unrelated part of the file — which matters because a scan must work while the app is
// mid-edit.
package tsrules

import (
	"os"
	"strconv"
	"strings"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/inventory"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/rules"
)

// Analyzer runs every frontend rule over one file.
type Analyzer struct{}

// Name identifies the analyzer in reports.
func (Analyzer) Name() string { return "tsrules" }

// Analyze returns findings for every TS/TSX/CSS file in the inventory.
func (Analyzer) Analyze(files []inventory.File) ([]findings.Finding, error) {
	var out []findings.Finding
	for i := range files {
		switch files[i].Language {
		case inventory.LanguageTS:
			out = append(out, analyzeTS(&files[i])...)
		case inventory.LanguageCSS:
			out = append(out, analyzeCSS(&files[i])...)
		}
	}
	return out, nil
}

// source is one read file.
type source struct {
	file  *inventory.File
	lines []string
}

// readSource loads a file, returning nil when unreadable.
func readSource(file *inventory.File) *source {
	raw, err := os.ReadFile(file.AbsPath)
	if err != nil {
		return nil
	}
	return &source{file: file, lines: strings.Split(string(raw), "\n")}
}

// isCommentLine reports whether a TypeScript line is a comment.
//
// Doc comments in this repo explain the rules ("never store a token in localStorage",
// "we never use dangerouslySetInnerHTML"), so a text matcher that does not skip comments
// reports the documentation as the violation.
func isCommentLine(line string) bool {
	trimmed := strings.TrimSpace(line)
	return strings.HasPrefix(trimmed, "//") ||
		strings.HasPrefix(trimmed, "/*") ||
		strings.HasPrefix(trimmed, "*") ||
		strings.HasPrefix(trimmed, "*/")
}

// isTestFile reports whether a path is a test or spec file.
func isTestFile(path string) bool {
	return strings.Contains(path, ".test.") || strings.Contains(path, ".spec.") ||
		strings.Contains(path, "/tests/") || strings.Contains(path, "/testdata/")
}

// analyzeTS runs the TypeScript rules.
func analyzeTS(file *inventory.File) []findings.Finding {
	src := readSource(file)
	if src == nil {
		return nil
	}

	var out []findings.Finding
	for i, line := range src.lines {
		trimmed := strings.TrimSpace(line)
		if isCommentLine(line) {
			continue
		}
		lineNo := i + 1

		// SCH-TS-001: apps must not import Base UI directly.
		if isAppFile(file.Path) && strings.Contains(trimmed, "@base-ui/react") &&
			(strings.Contains(trimmed, "import") || strings.Contains(trimmed, "require(")) {
			out = append(out, newFinding("SCH-TS-001", file.Path, lineNo,
				"@base-ui/react imported directly; import the wrapper from @scholarbot/ui"))
			continue
		}

		// SCH-TS-005: tokens must never reach web storage.
		if isStorageTokenWrite(trimmed) {
			out = append(out, newFinding("SCH-TS-005", file.Path, lineNo,
				"token written to web storage; keep it in memory (Mini App) or an httpOnly cookie"))
			continue
		}

		// SCH-TS-007: raw HTML injection.
		if strings.Contains(trimmed, "dangerouslySetInnerHTML") {
			out = append(out, newFinding("SCH-TS-007", file.Path, lineNo,
				"dangerouslySetInnerHTML renders unsanitized HTML; use the sanitizing Markdown component"))
			continue
		}

		// SCH-TS-003: raw fetch against a backend origin, in a component.
		if isComponentFile(file.Path) && isRawFetch(trimmed) {
			out = append(out, newFinding("SCH-TS-003", file.Path, lineNo,
				"raw fetch to a backend origin; call @scholarbot/api-client or a Server Action"))
			continue
		}

		// SCH-TS-009: payment success inferred from the URL. Test files assert on query
		// objects legitimately, so the rule only applies to app code.
		if !isTestFile(file.Path) && looksLikeRedirectSuccess(trimmed) {
			out = append(out, newFinding("SCH-TS-009", file.Path, lineNo,
				"payment success inferred from a URL parameter; poll GET /orders/{id} and require status=paid"))
			continue
		}

		// SCH-TS-010: plan logic instead of entitlements.
		if !isTestFile(file.Path) && isPlanCodeComparison(trimmed) {
			out = append(out, newFinding("SCH-TS-010", file.Path, lineNo,
				"plan code compared directly; read the entitlement from GET /me/entitlements"))
		}
	}

	// SCH-TS-002: 'use client' must not head a page or layout.
	if isRouteFile(file.Path) {
		for i, line := range src.lines {
			if i > 3 {
				break
			}
			trimmed := strings.TrimSpace(line)
			if trimmed == "" || strings.HasPrefix(trimmed, "//") {
				continue
			}
			if strings.HasPrefix(trimmed, "'use client'") || strings.HasPrefix(trimmed, "\"use client\"") {
				out = append(out, newFinding("SCH-TS-002", file.Path, i+1,
					"'use client' in a page or layout; extract the interactive part into a client component"))
			}
			break
		}
	}
	return out
}

// analyzeCSS runs the Khmer typography rule.
func analyzeCSS(file *inventory.File) []findings.Finding {
	src := readSource(file)
	if src == nil {
		return nil
	}

	var out []findings.Finding
	// Track block comments: the design-system CSS documents the Khmer rules in prose,
	// and that prose names letter-spacing and uppercase.
	inBlockComment := false
	for i, line := range src.lines {
		trimmed := strings.TrimSpace(line)
		if strings.Contains(trimmed, "/*") {
			inBlockComment = true
		}
		if inBlockComment {
			if strings.Contains(trimmed, "*/") {
				inBlockComment = false
			}
			continue
		}
		if trimmed == "" || strings.HasPrefix(trimmed, "//") {
			continue
		}

		lower := strings.ToLower(line)
		if strings.Contains(lower, "letter-spacing") && !strings.Contains(lower, "letter-spacing: normal") {
			out = append(out, newFinding("SCH-KM-005", file.Path, i+1,
				"letter-spacing breaks Khmer vowel stacking; remove it"))
			continue
		}
		if strings.Contains(lower, "text-transform") && strings.Contains(lower, "uppercase") {
			out = append(out, newFinding("SCH-KM-005", file.Path, i+1,
				"text-transform: uppercase corrupts Khmer text; remove it"))
			continue
		}
		if lineHeight, ok := parseLineHeight(lower); ok && lineHeight < 1.6 {
			out = append(out, newFinding("SCH-KM-005", file.Path, i+1,
				"line-height "+formatFloat(lineHeight)+" is below 1.6; Khmer subscripts will clip"))
		}
	}
	return out
}

// parseLineHeight extracts a unitless line-height below 4 (a relative value).
func parseLineHeight(line string) (float64, bool) {
	idx := strings.Index(line, "line-height")
	if idx < 0 {
		return 0, false
	}
	rest := line[idx:]
	colon := strings.Index(rest, ":")
	if colon < 0 {
		return 0, false
	}
	rest = rest[colon+1:]
	end := 0
	for end < len(rest) {
		ch := rest[end]
		if (ch >= '0' && ch <= '9') || ch == '.' {
			end++
			continue
		}
		break
	}
	if end == 0 {
		return 0, false
	}
	value, err := strconv.ParseFloat(rest[:end], 64)
	if err != nil {
		return 0, false
	}
	// A relative line-height is a small number; px/rem/% values are not comparable to
	// the 1.6 ratio rule.
	if value <= 0 || value >= 4 {
		return 0, false
	}
	return value, true
}

// isAppFile reports whether a path belongs to an app (not a package).
func isAppFile(path string) bool {
	return strings.HasPrefix(path, "web/apps/")
}

// isComponentFile reports whether a path is a component or hook.
func isComponentFile(path string) bool {
	if !strings.HasSuffix(path, ".tsx") && !strings.HasSuffix(path, ".ts") {
		return false
	}
	return strings.Contains(path, "/components/") || strings.Contains(path, "/features/") ||
		strings.Contains(path, "/app/") || strings.Contains(path, "/hooks/")
}

// isRouteFile reports whether a path is a Next.js page or layout.
func isRouteFile(path string) bool {
	base := path[strings.LastIndex(path, "/")+1:]
	return base == "page.tsx" || base == "layout.tsx" || base == "page.ts" || base == "layout.ts"
}

// isStorageTokenWrite reports whether a line stores something token-like in web storage.
func isStorageTokenWrite(line string) bool {
	lower := strings.ToLower(line)
	if !strings.Contains(lower, "localstorage") && !strings.Contains(lower, "sessionstorage") {
		return false
	}
	// Only setItem writes matter; reading a display preference is fine.
	if !strings.Contains(lower, "setitem") {
		return false
	}
	for _, word := range []string{"token", "session", "auth", "bearer", "jwt", "credential"} {
		if strings.Contains(lower, word) {
			return true
		}
	}
	return false
}

// isRawFetch reports whether a line calls the global fetch() against something other
// than this app's own Route Handlers.
//
// A relative /api/... URL is the BFF pattern: the Route Handler sets the httpOnly
// session cookie and proxies the SSE stream, which is exactly how
// FRONTEND_ARCHITECTURE.md §6 says those endpoints work. A backend origin, an
// env-provided base URL or a third-party host must go through @scholarbot/api-client,
// and that is what this rule reports.
//
// The call is matched as a whole word so `refetch(` (TanStack Query) is not mistaken for
// `fetch(`, and a prefixed identifier such as `apiClient.fetch(` is left alone because
// that *is* the API client being used.
func isRawFetch(line string) bool {
	idx := -1
	offset := 0
	for {
		found := strings.Index(line[offset:], "fetch(")
		if found < 0 {
			return false
		}
		idx = offset + found
		// Reject a prefixed identifier: the character before must not continue a name.
		if idx > 0 {
			prev := line[idx-1]
			isNameChar := prev == '_' || prev == '.' ||
				(prev >= 'a' && prev <= 'z') || (prev >= 'A' && prev <= 'Z') ||
				(prev >= '0' && prev <= '9')
			if isNameChar {
				offset = idx + len("fetch(")
				continue
			}
		}
		break
	}

	rest := strings.TrimSpace(line[idx+len("fetch("):])
	// A same-origin Route Handler path: single quoted, double quoted, or template literal.
	for _, prefix := range []string{`'/api/`, `"/api/`, "`/api/", `'/api?`, `"/api?`, "`/api?"} {
		if strings.HasPrefix(rest, prefix) {
			return false
		}
	}
	// Anything else must go through @scholarbot/api-client.
	return true
}

// looksLikeRedirectSuccess reports whether a line infers payment success from a URL.
func looksLikeRedirectSuccess(line string) bool {
	lower := strings.ToLower(line)
	// A redirect/query-param success check reads the URL or the route search params...
	readsURL := strings.Contains(lower, "searchparams") ||
		strings.Contains(lower, "location.href") ||
		strings.Contains(lower, "location.search") ||
		strings.Contains(lower, "window.location") ||
		strings.Contains(lower, "nexturl") ||
		strings.Contains(lower, "return_url")
	if !readsURL {
		return false
	}
	// ...and then concludes that payment succeeded from it.
	return strings.Contains(lower, "success") || strings.Contains(lower, "paid") ||
		strings.Contains(lower, "status ===")
}

// isPlanCodeComparison reports whether a line branches on a plan code.
func isPlanCodeComparison(line string) bool {
	if !strings.Contains(line, "plan") {
		return false
	}
	hasPlanLiteral := strings.Contains(line, "'pro'") || strings.Contains(line, `"pro"`) ||
		strings.Contains(line, "'max'") || strings.Contains(line, `"max"`) ||
		strings.Contains(line, "plan.code") || strings.Contains(line, "planCode")
	if !hasPlanLiteral {
		return false
	}
	for _, op := range []string{"===", "!==", "==", "!="} {
		if strings.Contains(line, op) {
			return true
		}
	}
	return false
}

// newFinding builds a finding from the catalog.
func newFinding(ruleID, file string, line int, message string) findings.Finding {
	rule, ok := rules.Get(ruleID)
	if !ok {
		rule = rules.Rule{ID: ruleID, Title: ruleID, Severity: findings.Major, Type: findings.TypeConvention}
	}
	finding := rule.NewFinding(file, line, message)
	finding.Source = "tsrules"
	return finding
}

// formatFloat renders a float with one decimal place.
func formatFloat(v float64) string {
	whole := int(v)
	frac := int((v - float64(whole)) * 10)
	return strconv.Itoa(whole) + "." + strconv.Itoa(frac)
}
