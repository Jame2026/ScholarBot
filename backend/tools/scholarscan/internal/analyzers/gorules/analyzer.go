// Package gorules implements the L2 deterministic checks over Go source.
//
// The checks are AST-informed where precision matters (finding real calls, not text
// that merely looks like a call) but deliberately do not require type checking: a
// scan must run on a workspace that may not compile yet, because that is exactly
// when a developer wants feedback. Where a check is unavoidably textual it is
// written conservatively — a missed finding is better than a wrong one, because a
// wrong finding trains people to ignore the tool.
package gorules

import (
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"strconv"
	"strings"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/inventory"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/rules"
)

// Source is one parsed Go file.
type Source struct {
	File    inventory.File
	Content string
	Lines   []string
	AST     *ast.File
	FSet    *token.FileSet
}

// Analyzer runs every Go rule over one file.
type Analyzer struct{}

// Name identifies the analyzer in reports.
func (Analyzer) Name() string { return "gorules" }

// Analyze returns findings for every Go file in the inventory.
func (Analyzer) Analyze(files []inventory.File) ([]findings.Finding, error) {
	var out []findings.Finding
	for _, file := range files {
		if file.Language != inventory.LanguageGo {
			continue
		}
		source := load(file)
		if source == nil {
			continue
		}
		out = append(out, analyzeFile(source)...)
	}
	return out, nil
}

// load reads and parses one Go file. A parse failure is not a scholarscan finding:
// the compiler reports it, and the text checks that follow still work.
func load(file inventory.File) *Source {
	raw, err := os.ReadFile(file.AbsPath)
	if err != nil {
		return nil
	}
	content := string(raw)
	source := &Source{File: file, Content: content, Lines: strings.Split(content, "\n")}

	fset := token.NewFileSet()
	parsed, parseErr := parser.ParseFile(fset, file.Path, content, parser.ParseComments)
	if parseErr == nil {
		source.AST = parsed
		source.FSet = fset
	}
	return source
}

// analyzeFile runs every per-file rule.
func analyzeFile(source *Source) []findings.Finding {
	var out []findings.Finding
	out = append(out, checkImports(source)...)
	out = append(out, checkTimeNow(source)...)
	out = append(out, checkPanic(source)...)
	out = append(out, checkContextFirstParam(source)...)
	out = append(out, checkGlobalMutableState(source)...)
	out = append(out, checkMoneyFloat(source)...)
	out = append(out, checkKhmerSlicing(source)...)
	out = append(out, checkCardDataLogging(source)...)
	out = append(out, checkSubscriptionStatus(source)...)
	return out
}

// ------------------------------------------------------------------ imports

// checkImports enforces the architecture rules that are visible from a file's
// import list alone: layer direction, cross-module access, and provider/SQL use in
// the wrong layer.
func checkImports(source *Source) []findings.Finding {
	if source.AST == nil {
		return nil
	}
	module := source.File.Module
	isController := (strings.HasPrefix(module, "http/controllers") || module == "telegram") && !isRepositoryOrModelFile(source.File.Path)
	isAdapter := strings.Contains(source.File.Path, "/adapters/")
	isRepository := strings.HasSuffix(source.File.Path, "/repository.go")
	isService := strings.HasSuffix(source.File.Path, "/service.go")

	var out []findings.Finding
	for _, spec := range source.AST.Imports {
		importPath, err := strconv.Unquote(spec.Path.Value)
		if err != nil {
			continue
		}
		line := source.lineOf(spec.Pos())

		// SCH-GO-007: a controller or handler must not touch the database.
		if isController && isDatabaseImport(importPath) {
			out = append(out, ruleFinding("SCH-GO-007", source.File.Path, line,
				"controller imports "+importPath+"; controllers must call a service, not the database"))
			continue
		}

		// SCH-GO-007 (continued): a controller must not import a module repository or model.
		if isController && isInternalRepositoryOrModel(importPath) {
			out = append(out, ruleFinding("SCH-GO-007", source.File.Path, line,
				"controller imports "+importPath+"; call the module's service interface instead"))
			continue
		}

		// SCH-GO-003: provider SDKs and HTTP clients live only in adapters/.
		if !isAdapter && isProviderSDKImport(importPath) {
			out = append(out, ruleFinding("SCH-GO-003", source.File.Path, line,
				"provider SDK "+importPath+" imported outside adapters/"))
			continue
		}

		// SCH-GO-002: no cross-module internals.
		if other, ok := otherModulePath(importPath, module); ok && !isRepositoryOrModelFile(source.File.Path) {
			// Services are the sanctioned boundary; a repository, model or jobs import is not.
			if isInternalRepositoryOrModel(importPath) || strings.Contains(importPath, "/jobs") {
				out = append(out, ruleFinding("SCH-GO-002", source.File.Path, line,
					"module "+module+" imports internals of module "+other+"; use its service interface"))
				continue
			}
		}

		// SCH-GO-001: repositories must not import upward into services or controllers.
		if isRepository && (strings.Contains(importPath, "internal/modules/") &&
			(strings.HasSuffix(importPath, "/service") || strings.Contains(importPath, "http/controllers"))) {
			out = append(out, ruleFinding("SCH-GO-001", source.File.Path, line,
				"repository imports "+importPath+"; dependencies point downward only"))
			continue
		}

		if isService && strings.Contains(importPath, "http/controllers") {
			out = append(out, ruleFinding("SCH-GO-001", source.File.Path, line,
				"service imports "+importPath+"; services must not depend on HTTP types"))
		}
	}
	return out
}

// isDatabaseImport reports whether an import path is a database driver, ORM or SQL package.
func isDatabaseImport(importPath string) bool {
	switch {
	case importPath == "database/sql", importPath == "database/sql/driver":
		return true
	case strings.HasPrefix(importPath, "gorm.io/"):
		return true
	case strings.HasPrefix(importPath, "github.com/jackc/"),
		strings.HasPrefix(importPath, "github.com/lib/pq"),
		strings.HasPrefix(importPath, "github.com/jmoiron/sqlx"):
		return true
	}
	return false
}

// isInternalRepositoryOrModel reports whether an import reaches a module's non-service internals.
func isInternalRepositoryOrModel(importPath string) bool {
	if !strings.Contains(importPath, "scholarbot/internal/modules/") {
		return false
	}
	// The module's service package itself is the public seam.
	rest := importPath[strings.Index(importPath, "scholarbot/internal/modules/")+len("scholarbot/internal/modules/"):]
	if strings.Count(rest, "/") == 0 {
		return false
	}
	return true
}

// providerSDKs are the third-party packages that must stay inside adapters/.
var providerSDKs = []string{
	"github.com/stripe/",
	"github.com/go-telegram-bot-api/",
	"github.com/go-telegram/",
	"github.com/anthropics/",
	"github.com/sashabaranov/go-openai",
	"github.com/openai/openai-go",
	"github.com/line/line-bot-sdk-go",
}

// isProviderSDKImport reports whether an import is a payment/LLM/Telegram SDK.
func isProviderSDKImport(importPath string) bool {
	for _, prefix := range providerSDKs {
		if strings.HasPrefix(importPath, prefix) {
			return true
		}
	}
	return false
}

// otherModulePath reports whether an import crosses into a different module, and
// names that module.
func otherModulePath(importPath, ownModule string) (string, bool) {
	const marker = "scholarbot/internal/modules/"
	idx := strings.Index(importPath, marker)
	if idx < 0 {
		return "", false
	}
	rest := importPath[idx+len(marker):]
	name := rest
	if slash := strings.Index(rest, "/"); slash > 0 {
		name = rest[:slash]
	}
	if name == "" || name == ownModule {
		return "", false
	}
	return name, true
}

// --------------------------------------------------------------- time and panic

// checkTimeNow enforces SCH-GO-004: business code takes time from the clock.
func checkTimeNow(source *Source) []findings.Finding {
	// Infrastructure and tooling have no injected clock by design: a pool, a queue
	// backoff timer and a CLI's elapsed time are not business rules. Test doubles and
	// adapters implement timeout behaviour, not domain time.
	if isInfrastructurePath(source.File.Path) {
		return nil
	}
	// Process startup and the composition root legitimately need the real time, and the
	// middleware measures request latency rather than domain time.
	if strings.HasPrefix(source.File.Path, "backend/cmd/") || source.File.Module == "app" ||
		source.File.Module == "middleware" {
		return nil
	}
	if source.File.IsTest || source.AST == nil {
		return nil
	}
	var out []findings.Finding
	ast.Inspect(source.AST, func(node ast.Node) bool {
		call, ok := node.(*ast.CallExpr)
		if !ok {
			return true
		}
		selector, ok := call.Fun.(*ast.SelectorExpr)
		if !ok {
			return true
		}
		ident, ok := selector.X.(*ast.Ident)
		if !ok || ident.Name != "time" {
			return true
		}
		switch selector.Sel.Name {
		case "Now", "Since", "Until":
			// `var now = func() time.Time { return time.Now() }` is the injectable seam
			// itself; the rule is about business code reaching past the seam.
			if isClockSeam(source, call) {
				return true
			}
			out = append(out, ruleFinding("SCH-GO-004", source.File.Path, source.lineOf(call.Pos()),
				"time."+selector.Sel.Name+"() called directly; inject clock.Clock and use s.clock.Now()"))
		}
		return true
	})
	return out
}

// checkPanic enforces SCH-GO-009: no panic outside process startup.
func checkPanic(source *Source) []findings.Finding {
	if source.AST == nil || strings.HasPrefix(source.File.Path, "backend/cmd/") || source.File.Module == "app" || source.File.IsTest {
		return nil
	}
	var out []findings.Finding
	ast.Inspect(source.AST, func(node ast.Node) bool {
		call, ok := node.(*ast.CallExpr)
		if !ok {
			return true
		}
		ident, ok := call.Fun.(*ast.Ident)
		if !ok || ident.Name != "panic" {
			return true
		}
		// Re-raising a value just recovered is deliberate control flow, not a crash:
		// it is how a transaction helper rolls back and still surfaces the original panic.
		if isRePanic(source, enclosingFuncLit(source, call.Pos()), call) {
			return true
		}
		out = append(out, ruleFinding("SCH-GO-009", source.File.Path, source.lineOf(call.Pos()),
			"panic() in library code; return an apperrors value instead"))
		return true
	})
	return out
}

// --------------------------------------------------------------- signatures

// checkContextFirstParam enforces SCH-GO-005 on exported methods.
func checkContextFirstParam(source *Source) []findings.Finding {
	if source.AST == nil {
		return nil
	}
	var out []findings.Finding
	for _, decl := range source.AST.Decls {
		fn, ok := decl.(*ast.FuncDecl)
		if !ok || fn.Name == nil || !fn.Name.IsExported() || fn.Type == nil || fn.Type.Params == nil {
			continue
		}
		params := fn.Type.Params.List
		if len(params) == 0 {
			continue
		}
		if isContextType(params[0].Type) && len(params[0].Names) <= 1 {
			continue
		}
		// Only flag a method that takes a context somewhere else in the list; a
		// function with no context at all is fine (it does not cross a boundary).
		hasContextLater := false
		for _, param := range params[1:] {
			if isContextType(param.Type) {
				hasContextLater = true
				break
			}
		}
		if !hasContextLater {
			continue
		}
		out = append(out, ruleFinding("SCH-GO-005", source.File.Path, source.lineOf(fn.Pos()),
			fn.Name.Name+" takes context.Context but not as the first parameter"))
	}
	return out
}

// isContextType reports whether an expression is context.Context.
func isContextType(expr ast.Expr) bool {
	selector, ok := expr.(*ast.SelectorExpr)
	if !ok {
		return false
	}
	ident, ok := selector.X.(*ast.Ident)
	return ok && ident.Name == "context" && selector.Sel.Name == "Context"
}

// ------------------------------------------------------------- global state

// checkGlobalMutableState enforces SCH-GO-006 at the top level: package-level `var`
// declarations that are maps, slices or pointers are shared mutable state unless
// they are marked as sentinel errors or explicitly documented.
func checkGlobalMutableState(source *Source) []findings.Finding {
	if source.AST == nil || source.File.IsTest {
		return nil
	}
	// These packages legitimately expose package-level values: error sentinels,
	// embedded file systems, and the middleware's default cookie name.
	switch source.File.Module {
	case "findings", "rules", "prompts", "middleware", "apperrors", "config":
		return nil
	}

	var out []findings.Finding
	for _, decl := range source.AST.Decls {
		gen, ok := decl.(*ast.GenDecl)
		if !ok || gen.Tok != token.VAR {
			continue
		}
		for _, spec := range gen.Specs {
			value, ok := spec.(*ast.ValueSpec)
			if !ok || len(value.Values) == 0 {
				continue
			}
			// A `var ErrX = errors.New(...)` sentinel is immutable in practice.
			if len(value.Names) == 1 && strings.HasPrefix(value.Names[0].Name, "Err") {
				continue
			}
			if !isMutableComposite(value.Values[0]) {
				continue
			}
			name := "var"
			if len(value.Names) > 0 {
				name = value.Names[0].Name
			}
			// A lookup table that is only ever read is not mutable state. Flagging it
			// would push people to turn every table into a function.
			if !isWrittenTo(source, name) {
				continue
			}
			out = append(out, ruleFinding("SCH-GO-006", source.File.Path, source.lineOf(gen.Pos()),
				"package-level mutable state "+name+" is written after declaration; inject dependencies instead"))
		}
	}
	return out
}

// isMutableComposite reports whether an expression is a map/slice composite literal
// or a call that likely returns one.
func isMutableComposite(expr ast.Expr) bool {
	switch value := expr.(type) {
	case *ast.CompositeLit:
		switch value.Type.(type) {
		case *ast.MapType, *ast.ArrayType:
			return true
		}
	case *ast.CallExpr:
		// make(map[...]) / make([]...) are the common global-mutable patterns.
		if ident, ok := value.Fun.(*ast.Ident); ok && ident.Name == "make" && len(value.Args) > 0 {
			switch value.Args[0].(type) {
			case *ast.MapType, *ast.ArrayType:
				return true
			}
		}
	}
	return false
}

// -------------------------------------------------------------- money

// checkMoneyFloat enforces SCH-PAY-001: no float money.
//
// The check looks for a money-ish identifier declared or assigned with a float type
// or a float literal. It is conservative: it needs the name to look like an amount
// or price, so ordinary float maths (scores, similarity, temperature) is not flagged.
func checkMoneyFloat(source *Source) []findings.Finding {
	if source.AST == nil {
		return nil
	}
	moneyWords := []string{"amount", "price", "cost", "total", "subtotal", "discount", "refund", "charge", "paymentamount"}

	var out []findings.Finding
	ast.Inspect(source.AST, func(node ast.Node) bool {
		switch value := node.(type) {
		case *ast.ValueSpec:
			isFloat := isFloatType(value.Type)
			if !isFloat {
				for _, expr := range value.Values {
					if isFloatLiteral(expr) {
						isFloat = true
						break
					}
				}
			}
			if !isFloat {
				return true
			}
			for _, name := range value.Names {
				if looksLikeMoney(name.Name, moneyWords) {
					out = append(out, ruleFinding("SCH-PAY-001", source.File.Path, source.lineOf(value.Pos()),
						"money value "+name.Name+" uses a float type; use kernel/money or int64 minor units"))
					break
				}
			}
		case *ast.AssignStmt:
			if len(value.Lhs) != 1 || len(value.Rhs) != 1 {
				return true
			}
			ident, ok := value.Lhs[0].(*ast.Ident)
			if !ok || !looksLikeMoney(ident.Name, moneyWords) {
				return true
			}
			if isFloatLiteral(value.Rhs[0]) {
				out = append(out, ruleFinding("SCH-PAY-001", source.File.Path, source.lineOf(value.Pos()),
					"money value "+ident.Name+" assigned a float literal; use minor units"))
			}
		}
		return true
	})
	return out
}

// isFloatType reports whether a type expression is float32 or float64.
func isFloatType(expr ast.Expr) bool {
	ident, ok := expr.(*ast.Ident)
	return ok && (ident.Name == "float32" || ident.Name == "float64")
}

// isFloatLiteral reports whether an expression is a float literal.
func isFloatLiteral(expr ast.Expr) bool {
	basic, ok := expr.(*ast.BasicLit)
	return ok && basic.Kind == token.FLOAT
}

// looksLikeMoney reports whether an identifier name suggests a money value.
func looksLikeMoney(name string, words []string) bool {
	lower := strings.ToLower(name)
	for _, word := range words {
		if strings.Contains(lower, word) {
			return true
		}
	}
	return false
}

// -------------------------------------------------------------- Khmer

// checkKhmerSlicing enforces SCH-KM-001: do not slice or measure Khmer prose by bytes
// or runes.
//
// Precision matters here more than in most rules. `len(x)` is correct for a slice and
// for an ASCII token; only a *string* holding Khmer prose is wrong. So the rule needs
// two facts: the identifier is declared `string` in this file, and its name means
// student-facing prose. Without both, it stays quiet.
func checkKhmerSlicing(source *Source) []findings.Finding {
	// The grapheme helpers are where this work belongs.
	if source.File.Module == "kernel/khmer" {
		return nil
	}
	if source.AST == nil || source.File.IsTest || isInfrastructurePath(source.File.Path) {
		return nil
	}
	// A test double's pseudo-embedding may use byte length on purpose.
	if strings.Contains(source.File.Path, "/adapters/fake/") {
		return nil
	}

	stringNames := declaredStringNames(source)
	comments := commentLines(source)

	var out []findings.Finding
	ast.Inspect(source.AST, func(node ast.Node) bool {
		call, ok := node.(*ast.CallExpr)
		if !ok {
			return true
		}

		// 1. []rune(x) on prose: the conversion itself implies rune-indexed slicing is
		//    about to happen, which splits Khmer clusters.
		if arrayType, ok := call.Fun.(*ast.ArrayType); ok {
			ident, ok := arrayType.Elt.(*ast.Ident)
			if !ok || ident.Name != "rune" || len(call.Args) != 1 {
				return true
			}
			if argIdent, ok := call.Args[0].(*ast.Ident); ok && isKhmerProseName(argIdent.Name) {
				line := source.lineOf(call.Pos())
				if codeLine(source, comments, line) {
					out = append(out, ruleFinding("SCH-KM-001", source.File.Path, line,
						"[]rune("+argIdent.Name+") indexes Khmer by rune; use khmer grapheme helpers"))
				}
			}
			return true
		}

		// 2. len(prose) uses byte length, not visible length.
		if ident, ok := call.Fun.(*ast.Ident); ok && ident.Name == "len" && len(call.Args) == 1 {
			argIdent, ok := call.Args[0].(*ast.Ident)
			if !ok {
				return true
			}
			if !stringNames[argIdent.Name] || !isKhmerProseName(argIdent.Name) {
				return true
			}
			line := source.lineOf(call.Pos())
			if codeLine(source, comments, line) {
				out = append(out, ruleFinding("SCH-KM-001", source.File.Path, line,
					"len("+argIdent.Name+") measures bytes; use khmer.CountGraphemes for Khmer text"))
			}
		}
		return true
	})
	return out
}

// -------------------------------------------------------------- payments

// checkCardDataLogging enforces SCH-PAY-005: no card data or raw payload in logs.
func checkCardDataLogging(source *Source) []findings.Finding {
	var out []findings.Finding
	lower := strings.ToLower(source.Content)
	// A log call is only a problem if the same line mentions sensitive data.
	for i, line := range source.Lines {
		lowerLine := strings.ToLower(line)
		if !strings.Contains(lowerLine, "log.") && !strings.Contains(lowerLine, "slog.") {
			continue
		}
		for _, secret := range []string{"cvv", "card_number", "cardnumber", "pan\"", "raw_response", "rawpayload", "raw_payload"} {
			if strings.Contains(lowerLine, secret) {
				out = append(out, ruleFinding("SCH-PAY-005", source.File.Path, i+1,
					"log line mentions "+strings.TrimSuffix(secret, "\"")+"; never log card data or raw payment payloads"))
				break
			}
		}
	}
	_ = lower
	return out
}

// checkSubscriptionStatus enforces SCH-GO-010: only billing assigns subscription status.
func checkSubscriptionStatus(source *Source) []findings.Finding {
	// billing owns the rule; the generated model and migrations may name the field.
	if source.File.Module == "billing" || source.File.IsTest {
		return nil
	}
	if !strings.Contains(source.Content, "Status") {
		return nil
	}
	var out []findings.Finding
	for i, line := range source.Lines {
		trimmed := strings.TrimSpace(line)
		// A direct assignment of a subscription-ish status literal.
		if !strings.Contains(trimmed, ".Status =") {
			continue
		}
		for _, literal := range []string{`"active"`, `"pending"`, `"past_due"`, `"canceled"`, `"expired"`} {
			if strings.Contains(trimmed, literal) {
				out = append(out, ruleFinding("SCH-GO-010", source.File.Path, i+1,
					"subscription status assigned outside billing; call billing.Service instead"))
				break
			}
		}
	}
	return out
}

// -------------------------------------------------------------- helpers

// ruleFinding builds a finding from the catalog, falling back to a generic rule when
// the ID is unknown so a typo cannot silently drop a finding.
func ruleFinding(ruleID, file string, line int, message string) findings.Finding {
	rule, ok := rules.Get(ruleID)
	if !ok {
		fallback := rules.Rule{
			ID: ruleID, Title: ruleID, Severity: findings.Major,
			Type: findings.TypeConvention,
		}
		return fallback.NewFinding(file, line, message)
	}
	return rule.NewFinding(file, line, message)
}

// lineOf converts a token position into a 1-based line number.
func (s *Source) lineOf(pos token.Pos) int {
	if s.FSet == nil {
		return 1
	}
	return s.FSet.Position(pos).Line
}
