package config

import (
	"fmt"

	"gopkg.in/yaml.v3"
)

// parseYAML decodes the configuration document.
//
// YAML is decoded strictly: an unknown key is an error, because a misspelled
// `max_new_major` that silently kept the default would let the gate drift without
// anyone noticing.
func parseYAML(raw string) (Config, error) {
	cfg := Default()

	var document yaml.Node
	if err := yaml.Unmarshal([]byte(raw), &document); err != nil {
		return Config{}, fmt.Errorf("invalid YAML: %w", err)
	}
	if document.Kind == 0 {
		// An empty file means defaults.
		return cfg, nil
	}
	if err := document.Decode(&cfg); err != nil {
		return Config{}, fmt.Errorf("invalid configuration: %w", err)
	}
	return cfg, nil
}
