package external

import (
	"os"
	"path/filepath"
	"testing"
)

// repositoryRootForTest walks up from the test binary's directory to the directory holding
// go.mod.
//
// Tests that shell out to a real analyzer must run it against the repository root, not the
// package directory the test binary is launched from; getting that wrong makes the analyzer
// see no Go packages and report "no go files to analyze".
func repositoryRootForTest() (string, error) {
	dir, err := os.Getwd()
	if err != nil {
		return "", err
	}
	for {
		if _, statErr := os.Stat(filepath.Join(dir, "scholarscan.yaml")); statErr == nil {
			return dir, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", os.ErrNotExist
		}
		dir = parent
	}
}

// requireRepositoryRoot fails the test when the workspace root cannot be found.
func requireRepositoryRoot(t *testing.T) string {
	t.Helper()
	root, err := repositoryRootForTest()
	if err != nil {
		t.Fatalf("locate repository root: %v", err)
	}
	return root
}
