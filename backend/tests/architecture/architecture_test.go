// Package architecture asserts the backend's structural rules (ARCHITECTURE.md §5, §6.6).
//
// The Go compiler already blocks imports of another module's `internal/` packages;
// these tests cover what the compiler cannot see: which layer may depend on which,
// and which module may call which. They read import lists only (no type checking), so
// they run in well under a second and need no database.
package architecture

import (
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"testing"
)

const modulePath = "github.com/Jame2026/ScholarBot/"

// allowedModuleDeps is the module dependency graph from ARCHITECTURE.md §5 rule 6.
// A new edge must be added here deliberately (and to the document), so a dependency
// that would create a cycle is caught in review and turned into an event instead.
var allowedModuleDeps = map[string][]string{
	"identity":      {},
	"catalog":       {},
	"notifications": {}, // leaf: everything may notify, notifications depends on nothing
	"billing":       {"identity"},
	"payments":      {"billing"},
	"ingestion":     {"catalog"},
	"ai":            {"catalog", "billing"},
	"telegram":      {"billing", "catalog", "ai", "identity", "notifications"},
	// admin is the back-office use-case module: it reads across the product, and
	// nothing may depend on it in return.
	"admin": {"ai", "billing", "catalog", "identity", "ingestion", "notifications", "payments", "telegram"},
}

// pkgImports maps a repo-relative package directory to the repo-internal packages
// its non-test files import (also repo-relative).
type pkgImports map[string][]string

func repoRoot(t *testing.T) string {
	t.Helper()
	root, err := filepath.Abs(filepath.Join("..", ".."))
	if err != nil {
		t.Fatalf("resolve repo root: %v", err)
	}
	if _, err := os.Stat(filepath.Join(root, "go.mod")); err != nil {
		t.Fatalf("repo root %s has no go.mod: %v", root, err)
	}
	return root
}

// scan parses the import block of every non-test Go file under the given roots.
func scan(t *testing.T, roots ...string) pkgImports {
	t.Helper()
	base := repoRoot(t)
	out := pkgImports{}
	fset := token.NewFileSet()
	for _, root := range roots {
		err := filepath.WalkDir(filepath.Join(base, root), func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if d.IsDir() {
				if d.Name() == "testdata" {
					return filepath.SkipDir
				}
				return nil
			}
			if !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
				return nil
			}
			file, err := parser.ParseFile(fset, path, nil, parser.ImportsOnly)
			if err != nil {
				return err
			}
			rel, err := filepath.Rel(base, filepath.Dir(path))
			if err != nil {
				return err
			}
			pkg := filepath.ToSlash(rel)
			for _, spec := range file.Imports {
				importPath, err := strconv.Unquote(spec.Path.Value)
				if err != nil {
					return err
				}
				if strings.HasPrefix(importPath, modulePath) {
					out[pkg] = append(out[pkg], strings.TrimPrefix(importPath, modulePath))
				}
			}
			return nil
		})
		if err != nil {
			t.Fatalf("scan %s: %v", root, err)
		}
	}
	return out
}

// moduleOf returns the module name for a path under internal/modules, or "".
func moduleOf(path string) string {
	rest, ok := strings.CutPrefix(path, "internal/modules/")
	if !ok {
		return ""
	}
	name, _, _ := strings.Cut(rest, "/")
	return name
}

func TestKernel_ImportsNothingFromTheApplication(t *testing.T) {
	for pkg, imports := range scan(t, "internal/kernel") {
		for _, imp := range imports {
			if !strings.HasPrefix(imp, "internal/kernel/") {
				t.Errorf("%s imports %s; the shared kernel may only import other kernel packages", pkg, imp)
			}
		}
	}
}

func TestPlatform_HasNoBusinessDependencies(t *testing.T) {
	for pkg, imports := range scan(t, "internal/platform") {
		for _, imp := range imports {
			if !strings.HasPrefix(imp, "internal/platform/") && !strings.HasPrefix(imp, "internal/kernel/") {
				t.Errorf("%s imports %s; platform is infrastructure and may only use platform and kernel", pkg, imp)
			}
		}
	}
}

func TestCompositionRoot_IsOnlyImportedByEntrypoints(t *testing.T) {
	for pkg, imports := range scan(t, "internal", "tools") {
		if strings.HasPrefix(pkg, "internal/app") {
			continue
		}
		for _, imp := range imports {
			if imp == "internal/app" {
				t.Errorf("%s imports the composition root; only cmd/* may (ARCHITECTURE.md §5 rule 5)", pkg)
			}
		}
	}
}

func TestModules_FollowTheAllowedDependencyGraph(t *testing.T) {
	seen := map[string]bool{}
	for pkg, imports := range scan(t, "internal/modules") {
		from := moduleOf(pkg)
		seen[from] = true
		allowed, known := allowedModuleDeps[from]
		if !known {
			t.Errorf("module %q is not in allowedModuleDeps; add it and its dependencies deliberately", from)
			continue
		}
		for _, imp := range imports {
			to := moduleOf(imp)
			if to == "" || to == from {
				continue
			}
			if !contains(allowed, to) {
				t.Errorf("%s imports module %s; %s → %s is not an allowed edge (ARCHITECTURE.md §5 rule 6). "+
					"Use an event if this would create a cycle", pkg, to, from, to)
			}
		}
	}
	for name := range allowedModuleDeps {
		if !seen[name] {
			t.Errorf("allowedModuleDeps lists %q but no such module exists under internal/modules", name)
		}
	}
}

func TestModules_AllowedGraphIsAcyclic(t *testing.T) {
	const (
		unvisited = iota
		visiting
		done
	)
	state := map[string]int{}
	var path []string
	var visit func(string)
	visit = func(name string) {
		switch state[name] {
		case visiting:
			t.Fatalf("module dependency cycle: %s → %s", strings.Join(path, " → "), name)
		case done:
			return
		}
		state[name] = visiting
		path = append(path, name)
		for _, dep := range allowedModuleDeps[name] {
			visit(dep)
		}
		path = path[:len(path)-1]
		state[name] = done
	}
	names := make([]string, 0, len(allowedModuleDeps))
	for name := range allowedModuleDeps {
		names = append(names, name)
	}
	sort.Strings(names)
	for _, name := range names {
		visit(name)
	}
}

func TestModules_DoNotImportTransportOrCompositionPackages(t *testing.T) {
	forbidden := []string{"internal/app", "internal/routes", "internal/http/", "internal/middleware"}
	for pkg, imports := range scan(t, "internal/modules") {
		for _, imp := range imports {
			for _, prefix := range forbidden {
				if imp == strings.TrimSuffix(prefix, "/") || strings.HasPrefix(imp, prefix) {
					t.Errorf("%s imports %s; modules must not depend on transport or wiring", pkg, imp)
				}
			}
		}
	}
}

func contains(list []string, s string) bool {
	for _, item := range list {
		if item == s {
			return true
		}
	}
	return false
}
