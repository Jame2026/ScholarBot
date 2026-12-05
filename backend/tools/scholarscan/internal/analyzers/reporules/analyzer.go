// Package reporules implements the repository-hygiene checks: configuration
// completeness, i18n key parity, and suppression validity.
//
// These rules span files rather than living inside one, which is why they get their
// own analyzer: they need the whole inventory to answer questions like "does every
// locale define every key".
package reporules

import (
	"os"
	"regexp"
	"sort"
	"strings"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/inventory"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/rules"
)

// Analyzer runs the repository-wide rules.
type Analyzer struct{}

// Name identifies the analyzer in reports.
func (Analyzer) Name() string { return "reporules" }

// Analyze returns findings for the whole inventory.
func (Analyzer) Analyze(files []inventory.File) ([]findings.Finding, error) {
	var out []findings.Finding
	out = append(out, checkEnvExample(files)...)
	out = append(out, checkI18nParity(files)...)
	out = append(out, checkSuppressions(files)...)
	return out, nil
}

// envVarPattern matches config key reads such as getenv("DB_HOST") or os.Getenv("X").
var envVarPattern = regexp.MustCompile(`(?:Getenv|getenv|LookupEnv|Env)\(\s*"([A-Z][A-Z0-9_]+)"`)

// checkEnvExample enforces SCH-REPO-001: every env var used in code is documented.
func checkEnvExample(files []inventory.File) []findings.Finding {
	var examplePath string
	for _, file := range files {
		if file.Path == ".env.example" {
			examplePath = file.AbsPath
			break
		}
	}
	if examplePath == "" {
		// Without an example file the rule cannot run; the absence itself is a
		// repository problem but not this rule's finding.
		return nil
	}

	raw, err := os.ReadFile(examplePath)
	if err != nil {
		return nil
	}
	documented := make(map[string]bool)
	for _, line := range strings.Split(string(raw), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		if key, _, ok := strings.Cut(line, "="); ok {
			documented[strings.TrimSpace(key)] = true
		}
	}

	var out []findings.Finding
	seen := make(map[string]bool)
	for _, file := range files {
		// Only the config package is authoritative about which keys exist; scanning
		// every file would flag test fixtures and documentation.
		if file.Module != "config" {
			continue
		}
		content, readErr := os.ReadFile(file.AbsPath)
		if readErr != nil {
			continue
		}
		for _, match := range envVarPattern.FindAllStringSubmatch(string(content), -1) {
			key := match[1]
			if seen[key] || documented[key] {
				continue
			}
			seen[key] = true
			out = append(out, newFinding("SCH-REPO-001", file.Path, 1,
				"environment variable "+key+" is not documented in .env.example"))
		}
	}
	return out
}

// yamlKeyPattern matches `  someKey:` at any nesting level.
var yamlKeyPattern = regexp.MustCompile(`^(\s*)([A-Za-z0-9_.\-]+):`)

// checkI18nParity enforces SCH-REPO-004: km and en catalogs carry the same keys.
func checkI18nParity(files []inventory.File) []findings.Finding {
	// Collect the key paths per catalog file.
	catalogs := map[string]map[string]bool{}
	for _, file := range files {
		if file.Language != inventory.LanguageYAML {
			continue
		}
		isBackendCatalog := strings.HasPrefix(file.Path, "backend/i18n/")
		if !isBackendCatalog {
			continue
		}
		keys, err := flattenYAMLKeys(file.AbsPath)
		if err != nil {
			continue
		}
		catalogs[file.Path] = keys
	}

	km, hasKM := catalogs["backend/i18n/km.yaml"]
	en, hasEN := catalogs["backend/i18n/en.yaml"]
	if !hasKM || !hasEN {
		return nil
	}

	var out []findings.Finding
	out = append(out, compareKeySets("backend/i18n/km.yaml", km, en)...)
	out = append(out, compareKeySets("backend/i18n/en.yaml", en, km)...)
	return out
}

// compareKeySets reports keys present in mine but absent from other.
func compareKeySets(ownFile string, mine, other map[string]bool) []findings.Finding {
	var out []findings.Finding
	missing := make([]string, 0)
	for key := range mine {
		// The `version` and `locale` header keys are metadata, not messages.
		if key == "version" || key == "locale" {
			continue
		}
		if !other[key] {
			missing = append(missing, key)
		}
	}
	sort.Strings(missing)
	for _, key := range missing {
		out = append(out, newFinding("SCH-REPO-004", ownFile, 1,
			"i18n key "+key+" is missing from the other locale"))
	}
	return out
}

// flattenYAMLKeys reads the leaf and branch key paths of a shallow YAML file.
func flattenYAMLKeys(path string) (map[string]bool, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	keys := make(map[string]bool)
	// Track the key at each indent level.
	type frame struct {
		indent int
		name   string
	}
	var stack []frame

	for _, line := range strings.Split(string(raw), "\n") {
		if strings.TrimSpace(line) == "" || strings.HasPrefix(strings.TrimSpace(line), "#") {
			continue
		}
		match := yamlKeyPattern.FindStringSubmatch(line)
		if match == nil {
			continue
		}
		indent := len(strings.ReplaceAll(match[1], "\t", "  "))
		name := match[2]

		for len(stack) > 0 && stack[len(stack)-1].indent >= indent {
			stack = stack[:len(stack)-1]
		}
		parts := make([]string, 0, len(stack)+1)
		for _, parent := range stack {
			parts = append(parts, parent.name)
		}
		parts = append(parts, name)
		keys[strings.Join(parts, ".")] = true
		stack = append(stack, frame{indent: indent, name: name})
	}
	return keys, nil
}

// suppressionPattern matches scholarscan suppression directives in any language.
var suppressionPattern = regexp.MustCompile(`scholarscan[:\-]ignore\s+(SCH-[A-Z]+-[0-9]+)(.*)`)

// reasonPattern matches the mandatory reason attribute.
var reasonPattern = regexp.MustCompile(`reason\s*=\s*"([^"]*)"`)

// expiryPattern matches an optional expiry attribute.
var expiryPattern = regexp.MustCompile(`expires\s*=\s*(\d{4}-\d{2}-\d{2})`)

// checkSuppressions enforces SCH-REPO-900: a suppression needs a reason, and one past
// its expiry becomes a finding itself.
func checkSuppressions(files []inventory.File) []findings.Finding {
	var out []findings.Finding
	for _, file := range files {
		content, err := os.ReadFile(file.AbsPath)
		if err != nil {
			continue
		}
		for i, line := range strings.Split(string(content), "\n") {
			match := suppressionPattern.FindStringSubmatch(line)
			if match == nil {
				continue
			}
			ruleID := match[1]
			rest := match[2]

			reasonMatch := reasonPattern.FindStringSubmatch(rest)
			if reasonMatch == nil || strings.TrimSpace(reasonMatch[1]) == "" {
				out = append(out, newFinding("SCH-REPO-900", file.Path, i+1,
					"suppression of "+ruleID+" has no reason"))
				continue
			}
			if _, ok := rules.Get(ruleID); !ok {
				out = append(out, newFinding("SCH-REPO-900", file.Path, i+1,
					"suppression references unknown rule "+ruleID))
				continue
			}
			if expiry := expiryPattern.FindStringSubmatch(rest); expiry != nil {
				if isExpired(expiry[1]) {
					out = append(out, newFinding("SCH-REPO-900", file.Path, i+1,
						"suppression of "+ruleID+" expired on "+expiry[1]))
				}
			}
		}
	}
	return out
}

// isExpired reports whether a YYYY-MM-DD date is in the past.
func isExpired(date string) bool {
	// String comparison works for ISO dates, and avoids parsing a date we already
	// validated by regex.
	today := currentDate()
	return date < today
}

// currentDate returns today's UTC date as YYYY-MM-DD.
func currentDate() string {
	// Kept in one place so tests can substitute it if needed.
	return nowUTC()
}

// newFinding builds a finding from the catalog.
func newFinding(ruleID, file string, line int, message string) findings.Finding {
	rule, ok := rules.Get(ruleID)
	if !ok {
		rule = rules.Rule{ID: ruleID, Title: ruleID, Severity: findings.Major, Type: findings.TypeConvention}
	}
	finding := rule.NewFinding(file, line, message)
	finding.Source = "reporules"
	return finding
}
