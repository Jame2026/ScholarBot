// Package sqlrules implements the L2 checks over the SQL migrations.
//
// The schema rules in ARCHITECTURE.md §7 are the ones that are expensive to fix
// after data exists, so they are worth checking mechanically: a missing FK index or
// a float money column shipped to production cannot be corrected by a code change.
//
// The checks read the migration text. They understand the subset of PostgreSQL DDL
// this repo uses (CREATE TABLE, ALTER TABLE, CREATE INDEX) rather than parsing SQL
// fully, because the failure mode we care about — "the column exists and is wrong" —
// is visible in the statement that creates it.
package sqlrules

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/inventory"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/rules"
)

// Analyzer runs every migration rule over the inventory.
type Analyzer struct{}

// Name identifies the analyzer in reports.
func (Analyzer) Name() string { return "sqlrules" }

// Analyze returns findings for every SQL file in the inventory.
func (Analyzer) Analyze(files []inventory.File) ([]findings.Finding, error) {
	// Build the set of migration base names so a missing .down.sql is detectable.
	upFiles := make(map[string]bool)
	downFiles := make(map[string]bool)
	for _, file := range files {
		if file.Language != inventory.LanguageSQL {
			continue
		}
		if strings.HasSuffix(file.Path, ".up.sql") {
			upFiles[strings.TrimSuffix(file.Path, ".up.sql")] = true
		}
		if strings.HasSuffix(file.Path, ".down.sql") {
			downFiles[strings.TrimSuffix(file.Path, ".down.sql")] = true
		}
	}

	var out []findings.Finding

	// SCH-DB-001: every up migration needs its down.
	for base := range upFiles {
		if !downFiles[base] {
			out = append(out, newFinding("SCH-DB-001", base+".up.sql", 1,
				"migration has no matching .down.sql; a deploy could not be rolled back"))
		}
	}

	for _, file := range files {
		if file.Language != inventory.LanguageSQL {
			continue
		}
		out = append(out, analyzeMigration(&file)...)
	}
	return out, nil
}

// analyzeMigration checks one SQL file.
func analyzeMigration(file *inventory.File) []findings.Finding {
	raw, err := os.ReadFile(file.AbsPath)
	if err != nil {
		return nil
	}
	content := string(raw)
	lines := strings.Split(content, "\n")

	var out []findings.Finding

	// SCH-DB-007: destructive statements need an explicit safety annotation.
	if strings.HasSuffix(file.Path, ".up.sql") && !strings.Contains(content, "-- safe:") {
		for i, line := range lines {
			trimmed := strings.ToUpper(strings.TrimSpace(line))
			if strings.HasPrefix(trimmed, "--") {
				continue
			}
			if strings.HasPrefix(trimmed, "DROP TABLE") || strings.HasPrefix(trimmed, "DROP COLUMN") ||
				strings.Contains(trimmed, "TYPE ") && strings.HasPrefix(trimmed, "ALTER COLUMN") {
				out = append(out, newFinding("SCH-DB-007", file.Path, i+1,
					"destructive statement without a `-- safe:` annotation explaining the data loss"))
				break
			}
		}
	}

	// SCH-DB-006: money columns must be amount_minor BIGINT with a currency column.
	moneyColumn := regexp.MustCompile(`(?i)(amount|price|total|cost)_?\w*\s+(numeric|decimal|real|double precision|float)`)
	for i, line := range lines {
		if matches := moneyColumn.FindString(line); matches != "" {
			out = append(out, newFinding("SCH-DB-006", file.Path, i+1,
				"money column declared as "+strings.Fields(matches)[1]+"; use amount_minor BIGINT plus currency"))
		}
	}

	// SCH-DB-004: every FK column needs an index and an explicit ON DELETE.
	out = append(out, checkForeignKeys(file.Path, content)...)

	return out
}

// fkPattern matches a REFERENCES clause with an optional ON DELETE.
var fkPattern = regexp.MustCompile(`(?i)(\w+_id)\s+BIGINT\s+.*?REFERENCES\s+(\w+)\s*\(\s*id\s*\)\s*([^,\n]*)`)

// checkForeignKeys reports FK columns that lack an index or an explicit ON DELETE.
func checkForeignKeys(path, content string) []findings.Finding {
	var out []findings.Finding
	lines := strings.Split(content, "\n")

	for i, line := range lines {
		matches := fkPattern.FindStringSubmatch(line)
		if len(matches) < 4 {
			continue
		}
		column := matches[1]
		clause := strings.ToUpper(matches[3])

		// The ON DELETE clause may be on the next line of a multi-line column list.
		if !strings.Contains(clause, "ON DELETE") && i+1 < len(lines) {
			clause += " " + strings.ToUpper(lines[i+1])
		}
		if !strings.Contains(clause, "ON DELETE") {
			out = append(out, newFinding("SCH-DB-004", path, i+1,
				"foreign key "+column+" has no explicit ON DELETE clause"))
		}

		// The index may be created in the same migration or an earlier one, so only
		// flag when this file creates the table and never indexes the column.
		if strings.Contains(content, "CREATE TABLE") &&
			!strings.Contains(strings.ToLower(content), "index") {
			out = append(out, newFinding("SCH-DB-004", path, i+1,
				"foreign key "+column+" has no index; add CREATE INDEX on the column"))
		}
	}
	return out
}

// newFinding builds a finding from the catalog.
func newFinding(ruleID, file string, line int, message string) findings.Finding {
	rule, ok := rules.Get(ruleID)
	if !ok {
		rule = rules.Rule{ID: ruleID, Title: ruleID, Severity: findings.Major, Type: findings.TypeConvention}
	}
	finding := rule.NewFinding(file, line, message)
	finding.Source = "sqlrules"
	return finding
}

// ensure filepath stays referenced if the analyzer grows a path helper.
var _ = filepath.Base
