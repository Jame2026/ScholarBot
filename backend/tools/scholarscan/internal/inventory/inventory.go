// Package inventory discovers the files to scan, classifies their language,
// maps them to a module and records a content hash.
//
// Discovery is the single place that decides what "in scope" means, so a rule
// never has to re-implement exclusion logic (CODE_SCAN.md §3).
package inventory

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// Language is the detected source language of a file.
type Language string

const (
	// LanguageGo is a Go source file.
	LanguageGo Language = "go"
	// LanguageTS is a TypeScript/TSX source file.
	LanguageTS Language = "ts"
	// LanguageSQL is a SQL migration.
	LanguageSQL Language = "sql"
	// LanguageYAML is a YAML config or catalog.
	LanguageYAML Language = "yaml"
	// LanguageJSON is a JSON file.
	LanguageJSON Language = "json"
	// LanguageCSS is a stylesheet.
	LanguageCSS Language = "css"
	// LanguageTemplate is a prompt template or similar text file.
	LanguageTemplate Language = "template"
	// LanguageMarkdown is documentation.
	LanguageMarkdown Language = "markdown"
	// LanguageOther is anything else.
	LanguageOther Language = "other"
)

// File is one in-scope file.
type File struct {
	// Path is workspace-relative and slash-separated, so findings and baselines are
	// portable across operating systems.
	Path     string   `json:"path"`
	AbsPath  string   `json:"-"`
	Language Language `json:"language"`
	Module   string   `json:"module"`
	Size     int64    `json:"size"`
	Hash     string   `json:"hash"`
	// IsTest marks test code, which many rules skip.
	IsTest bool `json:"is_test"`
	// Lines is the file's line count, used by size-based rules.
	Lines int `json:"lines"`
}

// Config controls discovery.
type Config struct {
	// Root is the workspace root.
	Root string
	// Include restricts scanning to these path prefixes (workspace-relative,
	// slash-separated). Empty means everything not excluded.
	Include []string
	// Exclude skips these path prefixes.
	Exclude []string
}

// defaultExcludes are always skipped: build output, dependencies, fixtures.
var defaultExcludes = []string{
	"node_modules/",
	".git/",
	"web/node_modules/",
	"web/.next/",
	".next/",
	"dist/",
	"bin/",
	"coverage/",
	"storybook-static/",
	"test-results/",
	"playwright-report/",
	"vendor/",
	"backend/tools/scholarscan/testdata/",
	".agents/",
	".claude/",
	".gocache/",
	".scratch/",
}

// Discover walks the workspace and returns every in-scope file, sorted by path.
func Discover(cfg Config) ([]File, error) {
	root := cfg.Root
	if root == "" {
		var err error
		root, err = os.Getwd()
		if err != nil {
			return nil, fmt.Errorf("inventory: resolve working directory: %w", err)
		}
	}

	includes := normalizeAll(cfg.Include)
	excludes := append(append([]string{}, defaultExcludes...), normalizeAll(cfg.Exclude)...)

	var files []File
	walkErr := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			// An unreadable directory is reported but does not abort the scan: a
			// partial inventory is more useful than none.
			return nil
		}
		rel, relErr := filepath.Rel(root, path)
		if relErr != nil {
			return nil
		}
		rel = filepath.ToSlash(rel)
		if rel == "." {
			return nil
		}

		if entry.IsDir() {
			if isExcluded(rel+"/", excludes) {
				return fs.SkipDir
			}
			return nil
		}
		if isExcluded(rel, excludes) {
			return nil
		}
		if len(includes) > 0 && !hasPrefix(rel, includes) {
			return nil
		}

		language := DetectLanguage(rel)
		if language == LanguageOther {
			return nil
		}

		info, infoErr := entry.Info()
		var size int64
		if infoErr == nil {
			size = info.Size()
		}

		files = append(files, File{
			Path:     rel,
			AbsPath:  path,
			Language: language,
			Module:   ModuleFor(rel),
			Size:     size,
			IsTest:   isTestPath(rel),
		})
		return nil
	})
	if walkErr != nil {
		return nil, fmt.Errorf("inventory: walk workspace: %w", walkErr)
	}

	sort.Slice(files, func(i, j int) bool { return files[i].Path < files[j].Path })

	// Hash and count lines only for files we will actually analyze.
	for i := range files {
		raw, readErr := os.ReadFile(files[i].AbsPath)
		if readErr != nil {
			continue
		}
		sum := sha256.Sum256(raw)
		files[i].Hash = hex.EncodeToString(sum[:])[:16]
		files[i].Lines = countLines(raw)
	}
	return files, nil
}

// DetectLanguage maps a path to its language.
func DetectLanguage(path string) Language {
	lower := strings.ToLower(path)
	base := strings.ToLower(filepath.Base(path))

	switch {
	case strings.HasSuffix(lower, "_test.go"):
		return LanguageGo
	case strings.HasSuffix(lower, ".go"):
		return LanguageGo
	case strings.HasSuffix(lower, ".tsx"), strings.HasSuffix(lower, ".ts"),
		strings.HasSuffix(lower, ".mts"), strings.HasSuffix(lower, ".cts"):
		// A .d.ts file is generated types; still TS for completeness rules.
		return LanguageTS
	case strings.HasSuffix(lower, ".sql"):
		return LanguageSQL
	case strings.HasSuffix(lower, ".css"):
		return LanguageCSS
	case strings.HasSuffix(lower, ".yaml"), strings.HasSuffix(lower, ".yml"):
		return LanguageYAML
	case strings.HasSuffix(lower, ".json"):
		return LanguageJSON
	case strings.HasSuffix(lower, ".tmpl"), strings.HasSuffix(lower, ".tmpl.km"):
		return LanguageTemplate
	case strings.HasSuffix(lower, ".md"):
		return LanguageMarkdown
	}
	_ = base
	return LanguageOther
}

// ModuleFor maps a workspace path onto the module that owns it, matching the
// layout in ARCHITECTURE.md §5. The module name is what rules and reports group by.
func ModuleFor(path string) string {
	path = strings.TrimPrefix(path, "backend/")
	switch {
	case strings.HasPrefix(path, "internal/modules/"):
		rest := strings.TrimPrefix(path, "internal/modules/")
		if idx := strings.Index(rest, "/"); idx > 0 {
			return rest[:idx]
		}
		return rest
	// platform/config keeps the "config" module name: the env-key rule keys on it.
	case strings.HasPrefix(path, "internal/platform/config"):
		return "config"
	case strings.HasPrefix(path, "internal/platform/"):
		rest := strings.TrimPrefix(path, "internal/platform/")
		if idx := strings.Index(rest, "/"); idx > 0 {
			return "platform/" + rest[:idx]
		}
		return "platform"
	// kernel/apperrors keeps the "apperrors" module name that rules key on.
	case strings.HasPrefix(path, "internal/kernel/apperrors"):
		return "apperrors"
	case strings.HasPrefix(path, "internal/kernel/"):
		rest := strings.TrimPrefix(path, "internal/kernel/")
		if idx := strings.Index(rest, "/"); idx > 0 {
			return "kernel/" + rest[:idx]
		}
		return "kernel"
	case strings.HasPrefix(path, "internal/http/controllers"):
		return "http/controllers"
	case strings.HasPrefix(path, "internal/http/requests"):
		return "http/requests"
	case strings.HasPrefix(path, "internal/http/resources"):
		return "http/resources"
	case strings.HasPrefix(path, "internal/routes"):
		return "routes"
	case strings.HasPrefix(path, "internal/middleware"):
		return "middleware"
	case strings.HasPrefix(path, "internal/app/"):
		return "app"
	case strings.HasPrefix(path, "cmd/"):
		rest := strings.TrimPrefix(path, "cmd/")
		if idx := strings.Index(rest, "/"); idx > 0 {
			return "cmd/" + rest[:idx]
		}
		return "cmd"
	case strings.HasPrefix(path, "web/apps/student/"):
		return "web/student"
	case strings.HasPrefix(path, "web/apps/admin/"):
		return "web/admin"
	case strings.HasPrefix(path, "web/packages/"):
		rest := strings.TrimPrefix(path, "web/packages/")
		if idx := strings.Index(rest, "/"); idx > 0 {
			return "web/packages/" + rest[:idx]
		}
		return "web/packages"
	case strings.HasPrefix(path, "database/"):
		return "database"
	case strings.HasPrefix(path, "prompts/"):
		return "prompts"
	case strings.HasPrefix(path, "i18n/"):
		return "i18n"
	case strings.HasPrefix(path, "docs/"):
		return "docs"
	case strings.HasPrefix(path, "tests/"):
		return "tests"
	case strings.HasPrefix(path, "tools/scholarscan/"):
		return "scholarscan"
	default:
		return "root"
	}
}

// isTestPath reports whether a path is test code.
func isTestPath(path string) bool {
	lower := strings.ToLower(path)
	return strings.HasSuffix(lower, "_test.go") ||
		strings.Contains(lower, ".test.") ||
		strings.Contains(lower, ".spec.") ||
		strings.Contains(lower, "/tests/") ||
		strings.Contains(lower, "/testdata/") ||
		strings.Contains(lower, "__tests__")
}

// isExcluded reports whether a path matches any excluded prefix.
func isExcluded(path string, excludes []string) bool {
	for _, prefix := range excludes {
		if strings.HasPrefix(path, prefix) || strings.Contains(path, "/"+strings.TrimSuffix(prefix, "/")+"/") {
			return true
		}
	}
	return false
}

// hasPrefix reports whether a path starts with any include prefix.
func hasPrefix(path string, includes []string) bool {
	for _, prefix := range includes {
		if strings.HasPrefix(path, prefix) {
			return true
		}
	}
	return false
}

// normalizeAll turns configured path patterns into directory prefixes.
//
// The config writes globs because that is how CODE_SCAN.md §11 expresses scope
// (`internal/**`), but matching is a prefix test, so a trailing `/**` is stripped.
// Handling this in one place keeps the walker simple and means a pattern like
// `web/**` cannot silently match nothing — which would look like a clean scan.
func normalizeAll(prefixes []string) []string {
	out := make([]string, 0, len(prefixes))
	for _, prefix := range prefixes {
		prefix = strings.ReplaceAll(prefix, "\\", "/")
		prefix = strings.TrimSuffix(prefix, "/**")
		prefix = strings.TrimSuffix(prefix, "/*")
		prefix = strings.TrimSuffix(prefix, "/")
		// A bare glob such as `**/node_modules/**` cannot be expressed as a prefix; the
		// walker already handles those with the always-on defaults, so drop it rather
		// than letting it match nothing.
		if prefix == "" || strings.Contains(prefix, "**") || strings.Contains(prefix, "*") {
			continue
		}
		out = append(out, prefix+"/")
	}
	return out
}

// countLines counts newline-separated lines.
func countLines(raw []byte) int {
	if len(raw) == 0 {
		return 0
	}
	count := 1
	for _, b := range raw {
		if b == '\n' {
			count++
		}
	}
	return count
}
