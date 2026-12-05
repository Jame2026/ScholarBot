// Command scholarscan is the ScholarBot code scanner: a SonarQube-style quality gate
// that knows this project's rules.
//
// It runs three layers (CODE_SCAN.md §2): L1 wraps mature analyzers, L2 applies the
// project-specific deterministic rules, and L3 (optional, off by default) asks an LLM
// for logic-level review. Findings are normalized into one model and filtered through a
// baseline and suppressions before the gate decides pass or fail.
//
// Usage:
//
//	scholarscan scan [--full] [--difu <reu>] [--path <dir>] [--layer l1,l2]
//	scholarscan explain <RULE_ID>
//	scholarscan rules list
//	scholarscan baseline create
//	scholarscan report --format json|sarif|md|terminal
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/analyzers/external"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/analyzers/gorules"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/analyzers/reporules"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/analyzers/sqlrules"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/analyzers/tsrules"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/config"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/inventory"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/policy"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/report"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/rules"
)

// version is the tool version, reported in SARIF and the JSON payload.
const version = "1.0.0"

// Exit codes (CODE_SCAN.md §12).
const (
	exitPass     = 0
	exitGateFail = 1
	exitToolErr  = 2
)

func main() {
	if len(os.Args) < 2 {
		usage()
		os.Exit(exitToolErr)
	}

	command := os.Args[1]
	args := os.Args[2:]

	var err error
	var exitCode int
	switch command {
	case "scan":
		exitCode, err = runScan(args)
	case "explain":
		exitCode, err = runExplain(args)
	case "rules":
		exitCode, err = runRules(args)
	case "baseline":
		exitCode, err = runBaseline(args)
	case "report":
		exitCode, err = runReport(args)
	case "version", "--version", "-v":
		fmt.Println("scholarscan", version)
	case "help", "--help", "-h":
		usage()
	default:
		fmt.Fprintf(os.Stderr, "scholarscan: unknown command %q\n\n", command)
		usage()
		exitCode = exitToolErr
	}

	if err != nil {
		fmt.Fprintf(os.Stderr, "scholarscan: %v\n", err)
	}
	os.Exit(exitCode)
}

// usage prints the command list.
func usage() {
	fmt.Fprint(os.Stderr, `scholarscan — the ScholarBot code scanner

Commands:
  scan       Run the analyzers and the quality gate
  explain    Show a rule's rationale, severity and fix guidance
  rules      List every rule, or one rule as JSON
  baseline   Manage the baseline of accepted pre-existing findings
  report     Re-render findings from a saved JSON report

Scan flags:
  --full            Scan the whole repository (default)
  --difu <reu>      Only report findings on changed code, using git difu against reu
  --path <dir>      Restrict the scan to a directory
  --layer l1,l2     Limit which analysis layers run
  --format <fmt>    terminal | json | sarif | md   (default terminal)
  --out <file>      Write the report to a file instead of stdout
  --no-baseline     Ignore the baseline file
  --fail-on <sev>   Override the gate's failing severities (comma separated)

Exit codes: 0 pass, 1 gate failed, 2 tool error.
`)
}

// repoRoot locates the repository root by walking up to scholarscan.yaml.
func repoRoot() (string, error) {
	dir, err := os.Getwd()
	if err != nil {
		return "", err
	}
	for {
		if _, statErr := os.Stat(filepath.Join(dir, config.DefaultPath)); statErr == nil {
			return dir, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", errors.New("scholarscan: not inside the ScholarBot repository (no scholarscan.yaml found)")
		}
		dir = parent
	}
}

// runScan is the main entrypoint.
func runScan(args []string) (int, error) {
	flags := flag.NewFlagSet("scan", flag.ContinueOnError)
	full := flags.Bool("full", true, "scan the whole repository")
	difuReu := flags.String("difu", "", "only report findings on code changed since this reu")
	pathFilter := flags.String("path", "", "restrict the scan to a directory")
	layerFlag := flags.String("layer", "", "comma-separated analysis layers to run (l1,l2,l3)")
	format := flags.String("format", "terminal", "report format: terminal|json|sarif|md")
	outFile := flags.String("out", "", "write the report to a file")
	noBaseline := flags.Bool("no-baseline", false, "ignore the baseline file")
	failOn := flags.String("fail-on", "", "override the gate's failing severities")
	if err := flags.Parse(args); err != nil {
		return exitToolErr, err
	}
	_ = full

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	root, err := repoRoot()
	if err != nil {
		return exitToolErr, err
	}

	cfg, err := config.Load(root)
	if err != nil {
		return exitToolErr, err
	}
	// A --layer flag overrides the config so a developer can skip L1 while iterating.
	if *layerFlag != "" {
		cfg.Analyzers.Layers = splitList(*layerFlag)
	}
	if *failOn != "" {
		overridden := make([]findings.Severity, 0)
		for _, name := range splitList(*failOn) {
			overridden = append(overridden, findings.Severity(strings.ToLower(name)))
		}
		cfg.Gate.FailOn = overridden
	}

	started := time.Now()

	// 1. Inventory.
	files, err := inventory.Discover(inventory.Config{
		Root:    root,
		Include: includeFor(cfg.Scope.Include, *pathFilter),
		Exclude: cfg.Scope.Exclude,
	})
	if err != nil {
		return exitToolErr, err
	}
	if len(files) == 0 {
		return exitToolErr, errors.New("scholarscan: no files in scope")
	}

	// 2. Custom analyzers (L2), plus wrapped tools (L1).
	all := make([]findings.Finding, 0, 256)
	statuses := make([]report.AnalyzerStatus, 0, 8)

	if cfg.LayerEnabled(findings.LayerL2) {
		all, statuses = runL2(ctx, root, files, cfg, all, statuses)
	}
	if cfg.LayerEnabled(findings.LayerL1) {
		all, statuses = runL1(ctx, root, cfg, all, statuses)
	}

	// 3. Normalize: overrides, dedupe, sort.
	cfg.ApplyOverrides(all)
	all = findings.Dedupe(all)
	findings.Sort(all)

	// 4. Suppressions, then baseline.
	suppressions := policy.LoadSuppressions(root, pathsOf(files))
	all, suppressedCount := policy.ApplySuppressions(all, suppressions)

	baselinedCount := 0
	if !*noBaseline {
		baselinePath := filepath.Join(root, "scholarscan.baseline.json")
		if baseline, loadErr := policy.LoadBaseline(baselinePath); loadErr == nil {
			baselinedCount = policy.ApplyBaseline(all, baseline)
		}
	}

	// In difu mode, findings on untouched lines are marked as baseline so the gate
	// only considers the change under review.
	if *difuReu != "" {
		if err := markUnchangedAsBaseline(ctx, root, *difuReu, all); err != nil {
			fmt.Fprintf(os.Stderr, "scholarscan: %v (continuing with a full-repo gate)\n", err)
		}
	}

	// 5. Gate.
	decision := cfg.Gate.Evaluate(all)

	total := findings.Count(all)
	summary := report.Summary{
		Mode:         modeName(*difuReu),
		Scope:        *pathFilter,
		FilesScanned: len(files),
		ToolVersion:  version,
		DurationMS:   time.Since(started).Milliseconds(),
		Gate:         decision,
		Counts:       total,
		Suppressed:   suppressedCount,
		Baselined:    baselinedCount,
		Analyzers:    statuses,
	}

	// 6. Report.
	writer, closeFn, err := openOutput(*outFile)
	if err != nil {
		return exitToolErr, err
	}
	defer closeFn()

	if err := render(writer, *format, root, summary, all); err != nil {
		return exitToolErr, err
	}

	return exitForStatus(statuses, decision.Passed), nil
}

// exitForStatus chooses the process exit code.
//
// CODE_SCAN.md §12 defines 2 as "tool error". That code is reserved for the case where an
// analyzer ran and failed: the findings are then incomplete, so a "pass" would be a rubber
// stamp on partial coverage. A tool that is simply not installed is a documented coverage
// gap, not an error, and does not change the exit code.
func exitForStatus(statuses []report.AnalyzerStatus, gatePassed bool) int {
	if len(report.Failures(statuses)) > 0 {
		return exitToolErr
	}
	if gatePassed {
		return exitPass
	}
	return exitGateFail
}

// runL2 runs the project-specific analyzers.
func runL2(
	ctx context.Context,
	root string,
	files []inventory.File,
	cfg config.Config,
	all []findings.Finding,
	statuses []report.AnalyzerStatus,
) ([]findings.Finding, []report.AnalyzerStatus) {
	_ = ctx

	analyzers := []struct {
		name  string
		check func([]inventory.File) ([]findings.Finding, error)
	}{
		{"gorules", gorules.Analyzer{}.Analyze},
		{"tsrules", tsrules.Analyzer{}.Analyze},
		{"sqlrules", sqlrules.Analyzer{}.Analyze},
		{"reporules", reporules.Analyzer{}.Analyze},
	}

	for _, analyzer := range analyzers {
		started := time.Now()
		found, err := analyzer.check(files)
		status := report.AnalyzerStatus{
			Name:       analyzer.name,
			Ran:        true,
			Findings:   len(found),
			DurationMS: time.Since(started).Milliseconds(),
		}
		if err != nil {
			status.Ran = false
			status.Reason = err.Error()
			fmt.Fprintf(os.Stderr, "scholarscan: %s failed: %v\n", analyzer.name, err)
		}
		statuses = append(statuses, status)
		all = append(all, found...)
	}
	_ = root
	_ = cfg
	return all, statuses
}

// runL1 runs the wrapped external tools.
func runL1(
	ctx context.Context,
	root string,
	cfg config.Config,
	all []findings.Finding,
	statuses []report.AnalyzerStatus,
) ([]findings.Finding, []report.AnalyzerStatus) {
	runner := external.Runner{Root: root, Timeout: 4 * time.Minute}

	tools := make([]external.Tool, 0, 4)
	if cfg.Analyzers.Golangci.Enabled {
		tools = append(tools, external.GolangciTool())
	}
	if cfg.Analyzers.Gitleaks.Enabled {
		tools = append(tools, external.GitleaksTool())
	}
	if cfg.Analyzers.Tsc.Enabled {
		tools = append(tools, external.TscTool())
	}

	for _, tool := range tools {
		result := runner.Run(ctx, tool, external.ModeFull)
		status := report.AnalyzerStatus{
			Name:       result.Tool,
			Ran:        result.Ran,
			Skipped:    result.Skipped,
			Reason:     result.SkipReason,
			Findings:   len(result.Findings),
			DurationMS: result.Duration.Milliseconds(),
		}
		if result.Error != "" {
			// Include the directory the tool ran in: a "no go files to analyze" report is
			// almost always a working-directory problem, and saying which directory turns a
			// confusing analyzer failure into a one-line diagnosis.
			status.Reason = result.Error + " (working directory: " + root + ")"
		}
		statuses = append(statuses, status)
		all = append(all, result.Findings...)
	}
	return all, statuses
}

// markUnchangedAsBaseline marks findings whose line is not part of the difu.
func markUnchangedAsBaseline(ctx context.Context, root, reu string, list []findings.Finding) error {
	changed, err := changedLines(ctx, root, reu)
	if err != nil {
		return err
	}
	if len(changed) == 0 {
		// An empty difu means nothing changed; marking everything baseline would make the
		// gate meaningless, so this is treated as an error the caller reports.
		return errors.New("scholarscan: the difu is empty; falling back to a full-repo gate")
	}
	for i := range list {
		lines, ok := changed[list[i].File]
		if !ok {
			list[i].Baseline = true
			continue
		}
		if !lines[list[i].StartLine] {
			list[i].Baseline = true
		}
	}
	return nil
}

// changedLines returns the set of added/modified lines per file for a difu.
func changedLines(ctx context.Context, root, reu string) (map[string]map[int]bool, error) {
	out, err := runGit(ctx, root, "difu", "--unified=0", reu+"...HEAD")
	if err != nil {
		return nil, err
	}
	changed := map[string]map[int]bool{}
	var file string
	for _, line := range strings.Split(out, "\n") {
		switch {
		case strings.HasPrefix(line, "+++ b/"):
			file = strings.TrimPrefix(line, "+++ b/")
			if _, ok := changed[file]; !ok {
				changed[file] = map[int]bool{}
			}
		case strings.HasPrefix(line, "+++ /dev/null"):
			file = ""
		case strings.HasPrefix(line, "@@"):
			// @@ -a,b +c,d @@ — the added range starts at c.
			start, count := parseHunkHeader(line)
			if file == "" || count == 0 {
				continue
			}
			for offset := 0; offset < count; offset++ {
				changed[file][start+offset] = true
			}
		}
	}
	return changed, nil
}

// parseHunkHeader extracts the added-range start and count from a unified difu hunk.
func parseHunkHeader(line string) (int, int) {
	plus := strings.Index(line, "+")
	if plus < 0 {
		return 0, 0
	}
	rest := line[plus+1:]
	end := strings.IndexAny(rest, " @")
	if end < 0 {
		return 0, 0
	}
	spec := strings.TrimSpace(rest[:end])
	startPart, countPart, hasCount := strings.Cut(spec, ",")
	start := parseInt(startPart)
	count := 1
	if hasCount {
		count = parseInt(countPart)
	}
	return start, count
}

// parseInt parses a decimal integer, returning 0 on failure.
func parseInt(s string) int {
	value := 0
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return 0
		}
		value = value*10 + int(s[i]-'0')
	}
	return value
}

// render writes the chosen report format.
func render(writer *os.File, format, root string, summary report.Summary, list []findings.Finding) error {
	switch strings.ToLower(format) {
	case "json":
		return report.WriteJSON(writer, summary, list)
	case "sarif":
		return findings.WriteSARIF(writer, list, version)
	case "md", "markdown":
		return report.WriteMarkdown(writer, summary, list)
	case "terminal", "":
		return report.WriteTerminal(writer, summary, list)
	default:
		return fmt.Errorf("scholarscan: unknown report format %q (use terminal, json, sarif or md)", format)
	}
}

// openOutput opens the report destination.
func openOutput(path string) (*os.File, func(), error) {
	if path == "" {
		return os.Stdout, func() {}, nil
	}
	file, err := os.Create(path)
	if err != nil {
		return nil, func() {}, fmt.Errorf("scholarscan: create %s: %w", path, err)
	}
	return file, func() { file.Close() }, nil
}

// modeName renders the scan mode for reports.
func modeName(difuReu string) string {
	if difuReu != "" {
		return "difu vs " + difuReu
	}
	return "full"
}

// includeFor combines the configured includes with an optional path filter.
func includeFor(configured []string, pathFilter string) []string {
	if pathFilter == "" {
		return configured
	}
	// A path filter wins outright: the user asked for one directory.
	return []string{strings.TrimSuffix(filepath.ToSlash(pathFilter), "/")}
}

// pathsOf returns the relative paths of the inventory.
func pathsOf(files []inventory.File) []string {
	out := make([]string, 0, len(files))
	for _, file := range files {
		out = append(out, file.Path)
	}
	return out
}

// splitList splits a comma-separated flag value.
func splitList(value string) []string {
	parts := strings.Split(value, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		if trimmed := strings.TrimSpace(part); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

// runExplain prints a rule's rationale.
func runExplain(args []string) (int, error) {
	if len(args) == 0 {
		return exitToolErr, errors.New("scholarscan: explain needs a rule id, e.g. scholarscan explain SCH-PAY-003")
	}
	ruleID := strings.ToUpper(strings.TrimSpace(args[0]))

	rule, ok := rules.Get(ruleID)
	if !ok {
		// A wrapped L1 rule is not in the catalog, so explain its prefix instead.
		if strings.HasPrefix(ruleID, "SCH-L1-") {
			fmt.Printf("%s\n\nWrapped external analyzer output.\nSeverity is assigned by the wrapper; see CODE_SCAN.md §6.\n", ruleID)
			return exitPass, nil
		}
		return exitToolErr, fmt.Errorf("scholarscan: unknown rule %q (run `scholarscan rules list`)", ruleID)
	}

	fmt.Printf("%s — %s\n\n", rule.ID, rule.Title)
	fmt.Printf("Severity: %s\nType:     %s\n\n", rule.Severity, rule.Type)
	fmt.Printf("Why:\n  %s\n\n", rule.Why)
	fmt.Printf("How to fix:\n  %s\n\n", rule.Fix)
	if len(rule.Tags) > 0 {
		fmt.Printf("Tags: %s\n", strings.Join(rule.Tags, ", "))
	}
	return exitPass, nil
}

// runRules lists the rule catalog.
func runRules(args []string) (int, error) {
	all := rules.All()
	if len(args) > 0 && args[0] == "list" && len(args) > 1 && args[1] == "--json" {
		return exitPass, report.WriteJSON(os.Stdout, report.Summary{}, nil)
	}

	fmt.Printf("%-13s %-9s %s\n", "RULE", "SEVERITY", "TITLE")
	fmt.Println(strings.Repeat("-", 90))
	for _, rule := range all {
		fmt.Printf("%-13s %-9s %s\n", rule.ID, rule.Severity, rule.Title)
	}
	fmt.Printf("\n%d rules. Use `scholarscan explain <RULE_ID>` for rationale and fix guidance.\n", len(all))
	return exitPass, nil
}

// runBaseline manages the accepted-debt snapshot.
func runBaseline(args []string) (int, error) {
	if len(args) == 0 || args[0] != "create" {
		return exitToolErr, errors.New("scholarscan: usage: scholarscan baseline create")
	}

	root, err := repoRoot()
	if err != nil {
		return exitToolErr, err
	}
	// A baseline is created from a full L2 scan: that is the set of findings this repo
	// accepts as pre-existing debt.
	cfg, err := config.Load(root)
	if err != nil {
		return exitToolErr, err
	}
	cfg.Analyzers.Layers = []string{"L2"}

	files, err := inventory.Discover(inventory.Config{Root: root, Include: cfg.Scope.Include, Exclude: cfg.Scope.Exclude})
	if err != nil {
		return exitToolErr, err
	}

	var all []findings.Finding
	for _, analyzer := range []func([]inventory.File) ([]findings.Finding, error){
		gorules.Analyzer{}.Analyze,
		tsrules.Analyzer{}.Analyze,
		sqlrules.Analyzer{}.Analyze,
		reporules.Analyzer{}.Analyze,
	} {
		found, analyzeErr := analyzer(files)
		if analyzeErr != nil {
			return exitToolErr, analyzeErr
		}
		all = append(all, found...)
	}
	cfg.ApplyOverrides(all)
	all = findings.Dedupe(all)

	suppressions := policy.LoadSuppressions(root, pathsOf(files))
	all, _ = policy.ApplySuppressions(all, suppressions)

	baseline := policy.CreateBaseline(all)
	path := filepath.Join(root, "scholarscan.baseline.json")
	if err := baseline.Save(path); err != nil {
		return exitToolErr, err
	}
	fmt.Printf("Baseline written to %s with %d accepted finding(s).\n", path, baseline.Len())
	fmt.Println("Later runs report only findings outside this snapshot.")
	return exitPass, nil
}

// runReport re-renders a saved JSON report in another format.
func runReport(args []string) (int, error) {
	flags := flag.NewFlagSet("report", flag.ContinueOnError)
	input := flags.String("in", "", "saved JSON report")
	format := flags.String("format", "terminal", "terminal|sarif|md")
	if err := flags.Parse(args); err != nil {
		return exitToolErr, err
	}
	if *input == "" {
		return exitToolErr, errors.New("scholarscan: report needs --in <file>")
	}

	raw, err := os.ReadFile(*input)
	if err != nil {
		return exitToolErr, fmt.Errorf("scholarscan: read %s: %w", *input, err)
	}
	var document report.Document
	if err := jsonUnmarshal(raw, &document); err != nil {
		return exitToolErr, fmt.Errorf("scholarscan: parse %s: %w", *input, err)
	}

	switch strings.ToLower(*format) {
	case "json":
		return exitPass, report.WriteJSON(os.Stdout, document.Summary, document.Findings)
	case "sarif":
		return exitPass, findings.WriteSARIF(os.Stdout, document.Findings, version)
	case "md", "markdown":
		return exitPass, report.WriteMarkdown(os.Stdout, document.Summary, document.Findings)
	default:
		return exitPass, report.WriteTerminal(os.Stdout, document.Summary, document.Findings)
	}
}
