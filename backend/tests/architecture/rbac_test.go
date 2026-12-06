package architecture

import (
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"testing"

	"github.com/Jame2026/ScholarBot/internal/kernel/authz"
)

// The roles rows seeded by migrations must match the system roles in code, or a
// grant of a code-defined role would fail at runtime.
func TestMigrationRolesMatchAuthzBundles(t *testing.T) {
	sql, err := os.ReadFile(filepath.Join(repoRoot(t), "database", "migrations", "000010_rbac.up.sql"))
	if err != nil {
		t.Fatal(err)
	}
	insert := regexp.MustCompile(`(?s)INSERT INTO roles \(code[^)]*\) VALUES(.*?);`).FindSubmatch(sql)
	if insert == nil {
		t.Fatal("no INSERT INTO roles found")
	}
	matches := regexp.MustCompile(`\(\s*'([a-z_]+)'`).FindAllSubmatch(insert[1], -1)
	seeded := make([]string, 0, len(matches))
	for _, m := range matches {
		seeded = append(seeded, string(m[1]))
	}

	bundles := authz.Bundles()
	defined := make([]string, 0, len(bundles))
	for role := range bundles {
		defined = append(defined, role)
	}
	sort.Strings(seeded)
	sort.Strings(defined)

	if len(seeded) != len(defined) {
		t.Fatalf("migration roles %v, authz roles %v", seeded, defined)
	}
	for i := range seeded {
		if seeded[i] != defined[i] {
			t.Fatalf("migration roles %v, authz roles %v", seeded, defined)
		}
	}
}
