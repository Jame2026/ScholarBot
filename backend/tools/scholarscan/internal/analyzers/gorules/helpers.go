package gorules

import (
	"go/ast"
	"go/token"
	"strings"
)

// This file holds the helpers that make the rules precise instead of merely
// suggestive. Each one exists because a naive check produced a finding that a
// reviewer would reasonably call wrong, and a wrong finding is expensive: it costs
// trust in the whole gate.

// commentLines returns the set of 1-based line numbers that are pure comments.
//
// Text rules must skip these. A doc comment that says "never store a token in
// localStorage" must not itself be reported as storing a token in localStorage.
func commentLines(source *Source) map[int]bool {
	if source.AST == nil {
		return map[int]bool{}
	}
	out := make(map[int]bool)
	for _, group := range source.AST.Comments {
		for _, comment := range group.List {
			if source.FSet == nil {
				continue
			}
			start := source.FSet.Position(comment.Pos()).Line
			end := source.FSet.Position(comment.End()).Line
			for line := start; line <= end; line++ {
				out[line] = true
			}
		}
	}
	return out
}

// codeLine reports whether a line contains code rather than only a comment.
func codeLine(source *Source, comments map[int]bool, line int) bool {
	if comments[line] {
		return false
	}
	if line >= 1 && line <= len(source.Lines) {
		trimmed := strings.TrimSpace(source.Lines[line-1])
		if strings.HasPrefix(trimmed, "//") || strings.HasPrefix(trimmed, "/*") || strings.HasPrefix(trimmed, "*") {
			return false
		}
	}
	return true
}

// isRepositoryOrModelFile reports whether this file is a persistence file.
//
// Module-level rules key off "which layer owns this file", and the telegram module is
// the one that holds both a bot handler (no SQL allowed) and repositories (SQL is the
// point). Distinguishing by file rather than by module is what makes SCH-GO-007
// correct instead of noisy.
func isRepositoryOrModelFile(path string) bool {
	base := path[strings.LastIndex(path, "/")+1:]
	return base == "repository.go" || base == "model.go" || base == "migrate.go" || base == "db.go"
}

// declaredStringNames collects the identifiers declared as `string` in the file, by
// parameter or by var/const declaration.
//
// SCH-KM-001 needs to know that `len(x)` is measuring a string, not a slice: `len`
// on a slice is always correct, and flagging it is exactly the kind of false positive
// that makes a rule worthless.
func declaredStringNames(source *Source) map[string]bool {
	if source.AST == nil {
		return map[string]bool{}
	}
	names := make(map[string]bool)

	ast.Inspect(source.AST, func(node ast.Node) bool {
		switch value := node.(type) {
		case *ast.Field:
			if ident, ok := value.Type.(*ast.Ident); ok && ident.Name == "string" {
				for _, name := range value.Names {
					names[name.Name] = true
				}
			}
		case *ast.ValueSpec:
			if ident, ok := value.Type.(*ast.Ident); ok && ident.Name == "string" {
				for _, name := range value.Names {
					names[name.Name] = true
				}
			}
		case *ast.AssignStmt:
			// x := "..."
			if len(value.Lhs) != len(value.Rhs) {
				return true
			}
			for i, rhs := range value.Rhs {
				if basic, ok := rhs.(*ast.BasicLit); ok && basic.Kind == token.STRING {
					if ident, ok := value.Lhs[i].(*ast.Ident); ok {
						names[ident.Name] = true
					}
				}
			}
		}
		return true
	})
	return names
}

// khmerTextWords are the identifier fragments that reliably mean "Khmer prose shown to
// a student". The list is deliberately short: "text", "name" and "message" are absent
// because they appear on ASCII commands, log keys and field names where byte length is
// correct.
var khmerTextWords = []string{
	"titlekm", "summarykm", "bodykm", "headingkm", "contentkm",
	"title", "summary", "body", "heading", "question", "answer", "displayname",
}

// isKhmerProseName reports whether an identifier name means user-facing Khmer text.
func isKhmerProseName(name string) bool {
	lower := strings.ToLower(strings.ReplaceAll(name, "_", ""))
	// A plural is a slice, not prose.
	if strings.HasSuffix(lower, "s") && !strings.HasSuffix(lower, "ss") {
		return false
	}
	for _, word := range khmerTextWords {
		if strings.Contains(lower, word) {
			return true
		}
	}
	return false
}

// isRePanic reports whether a panic call re-raises a value recovered in the same
// function.
//
// `panic(r)` inside `defer func(){ if r := recover(); r != nil { panic(r) } }()` is the
// standard way to let a transaction helper roll back and still surface the original
// panic. It is correct, and flagging it would push people to swallow panics instead.
func isRePanic(source *Source, fn *ast.FuncLit, call *ast.CallExpr) bool {
	if fn == nil {
		return false
	}
	var panicked ast.Expr
	if len(call.Args) != 1 {
		return false
	}
	panicked = call.Args[0]

	// Find `r := recover()` in the same function literal and compare names.
	recovered := ""
	ast.Inspect(fn, func(node ast.Node) bool {
		assign, ok := node.(*ast.AssignStmt)
		if !ok || len(assign.Rhs) != 1 {
			return true
		}
		callExpr, ok := assign.Rhs[0].(*ast.CallExpr)
		if !ok {
			return true
		}
		ident, ok := callExpr.Fun.(*ast.Ident)
		if !ok || ident.Name != "recover" {
			return true
		}
		if len(assign.Lhs) == 1 {
			if name, ok := assign.Lhs[0].(*ast.Ident); ok {
				recovered = name.Name
			}
		}
		return true
	})
	if recovered == "" {
		return false
	}
	if ident, ok := panicked.(*ast.Ident); ok && ident.Name == recovered {
		return true
	}
	_ = source
	return false
}

// enclosingFuncLit finds the function literal that contains pos.
func enclosingFuncLit(source *Source, pos token.Pos) *ast.FuncLit {
	if source.AST == nil {
		return nil
	}
	var found *ast.FuncLit
	ast.Inspect(source.AST, func(node ast.Node) bool {
		lit, ok := node.(*ast.FuncLit)
		if !ok {
			return true
		}
		if lit.Pos() <= pos && pos <= lit.End() {
			// Keep the innermost match.
			found = lit
		}
		return true
	})
	return found
}

// isWrittenTo reports whether an identifier is assigned or mutated anywhere in the file.
//
// A package-level map or slice that is only ever read is a lookup table, not mutable
// state. SCH-GO-006 targets mutation, so the rule must look for a write.
func isWrittenTo(source *Source, name string) bool {
	if source.AST == nil {
		return false
	}
	written := false
	ast.Inspect(source.AST, func(node ast.Node) bool {
		if written {
			return false
		}
		switch value := node.(type) {
		case *ast.AssignStmt:
			for _, lhs := range value.Lhs {
				if targetName(lhs) == name {
					written = true
				}
			}
		case *ast.IncDecStmt:
			if targetName(value.X) == name {
				written = true
			}
		case *ast.IndexExpr:
			// `name[key] = ...` appears as an AssignStmt whose Lhs is an IndexExpr.
			if ident, ok := value.X.(*ast.Ident); ok && ident.Name == name {
				// Only an assignment makes this a write; a read is fine. The AssignStmt
				// case above already caught writes, so nothing to do here.
				_ = ident
			}
		}
		return true
	})
	return written
}

// targetName extracts the identifier at the root of an assignment target.
func targetName(expr ast.Expr) string {
	switch value := expr.(type) {
	case *ast.Ident:
		return value.Name
	case *ast.IndexExpr:
		if ident, ok := value.X.(*ast.Ident); ok {
			return ident.Name
		}
	case *ast.SelectorExpr:
		if ident, ok := value.X.(*ast.Ident); ok {
			return ident.Name
		}
	}
	return ""
}

// isInfrastructurePath reports whether a file is cross-cutting infrastructure or tooling
// where reading the real clock is correct.
//
// The clock convention exists so *business rules* are testable. A connection pool, a job
// queue's backoff timer and a CLI's elapsed-time measurement have no injected clock and
// should not grow one: they would still be untestable in the ways that matter, and the
// injection would be ceremony.
func isInfrastructurePath(path string) bool {
	switch {
	case strings.HasPrefix(path, "backend/internal/platform/"):
		return true
	case strings.HasPrefix(path, "backend/tools/scholarscan/"):
		return true
	case strings.Contains(path, "/adapters/"):
		return true
	case strings.HasSuffix(path, "_test.go"):
		return true
	}
	return false
}

// isClockSeam reports whether a time.Now call is the body of an injectable seam, that
// is, a function literal assigned to a package-level variable or a struct field.
//
// `var now = func() time.Time { return time.Now().UTC() }` on the telegram verifier is
// the seam itself: tests replace `now`, and every rule that matters goes through it.
// Reporting it would tell the author to replace their only clock with another clock.
func isClockSeam(source *Source, call *ast.CallExpr) bool {
	lit := enclosingFuncLit(source, call.Pos())
	if lit == nil {
		return false
	}
	// The literal must be the direct value of an assignment: `x := func() ...` or
	// `x: func() ...`, which is how a seam is declared.
	return valueSpecHoldsFuncLit(source, lit) || structFieldHoldsFuncLit(source, lit)
}

// valueSpecHoldsFuncLit reports whether a function literal is assigned to a name.
func valueSpecHoldsFuncLit(source *Source, lit *ast.FuncLit) bool {
	if source.AST == nil {
		return false
	}
	found := false
	ast.Inspect(source.AST, func(node ast.Node) bool {
		if found {
			return false
		}
		switch value := node.(type) {
		case *ast.ValueSpec:
			for _, expr := range value.Values {
				if expr == lit {
					found = true
				}
			}
		case *ast.AssignStmt:
			for _, expr := range value.Rhs {
				if expr == lit {
					found = true
				}
			}
		case *ast.KeyValueExpr:
			if value.Value == lit {
				found = true
			}
		}
		return true
	})
	return found
}

// structFieldHoldsFuncLit reports whether a function literal initialises a struct field,
// which is also a seam shape ("now: func() time.Time { ... }").
func structFieldHoldsFuncLit(source *Source, lit *ast.FuncLit) bool {
	return valueSpecHoldsFuncLit(source, lit)
}
