package inventory

import "testing"

func TestModuleFor_BackendPaths(t *testing.T) {
	cases := map[string]string{
		"backend/internal/modules/billing/service.go": "billing",
		"backend/internal/platform/config/config.go":  "config",
		"backend/internal/kernel/khmer/khmer.go":      "kernel/khmer",
		"backend/internal/app/wiring.go":              "app",
		"backend/cmd/api/main.go":                     "cmd/api",
		"backend/i18n/km.yaml":                        "i18n",
	}
	for path, want := range cases {
		if got := ModuleFor(path); got != want {
			t.Errorf("ModuleFor(%q) = %q, want %q", path, got, want)
		}
	}
}
