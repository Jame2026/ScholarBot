package external

import (
	"testing"
)

// TestParseGolangci_TrailingSummary is the regression test for a bug that made every
// scan report zero Go findings: golangci-lint prints its JSON document and then a human
// summary ("140 issues:") on the same stream, and json.Unmarshal rejects the trailing
// text. Because the error was swallowed by the runner, the scanner reported a clean
// bill of health on a repository with 140 lint issues — the worst possible failure mode
// for a quality gate.
func TestParseGolangci_TrailingSummary(t *testing.T) {
	t.Parallel()

	output := []byte(`{"Issues":[
		{"FromLinter":"errcheck","Text":"Error return value of ` + "`resp.Body.Close`" + ` is not checked","Severity":"","Pos":{"Filename":"internal/modules/ai/adapters/openai/client.go","Line":140,"Column":23}},
		{"FromLinter":"revive","Text":"redefinition of the built-in function min","Severity":"warning","Pos":{"Filename":"internal/config/config.go","Line":369,"Column":43}}
	],"Report":{"Linters":[]}}
140 issues:
* contextcheck: 1
* errcheck: 17
`)

	got, err := parseGolangci(output)
	if err != nil {
		t.Fatalf("parseGolangci() error = %v", err)
	}
	if len(got) != 2 {
		t.Fatalf("parseGolangci() returned %d findings, want 2", len(got))
	}

	first := got[0]
	if first.RuleID != "SCH-L1-GO-ERRCHECK" {
		t.Fatalf("rule id = %q, want SCH-L1-GO-ERRCHECK", first.RuleID)
	}
	if first.File != "internal/modules/ai/adapters/openai/client.go" {
		t.Fatalf("file = %q", first.File)
	}
	if first.StartLine != 140 {
		t.Fatalf("line = %d, want 140", first.StartLine)
	}
	if first.Layer != "L1" {
		t.Fatalf("layer = %q, want L1", first.Layer)
	}
	if first.Fingerprint == "" {
		t.Fatal("expected a fingerprint")
	}
}

// TestParseGolangci_CleanRun locks in that a genuinely clean run yields no findings.
func TestParseGolangci_CleanRun(t *testing.T) {
	t.Parallel()

	got, err := parseGolangci([]byte(`{"Issues":[],"Report":{"Linters":[]}}
0 issues.
`))
	if err != nil {
		t.Fatalf("parseGolangci() error = %v", err)
	}
	if len(got) != 0 {
		t.Fatalf("parseGolangci() returned %d findings, want 0", len(got))
	}
}

// TestParseGolangci_LeadingLogLines locks in that a tool banner before the JSON does not
// defeat the parser.
func TestParseGolangci_LeadingLogLines(t *testing.T) {
	t.Parallel()

	output := []byte(`level=info msg="running linters"
{"Issues":[{"FromLinter":"govet","Text":"unreachable code","Severity":"","Pos":{"Filename":"a.go","Line":3,"Column":1}}]}
1 issues:
`)
	got, err := parseGolangci(output)
	if err != nil {
		t.Fatalf("parseGolangci() error = %v", err)
	}
	if len(got) != 1 {
		t.Fatalf("parseGolangci() returned %d findings, want 1", len(got))
	}
}
