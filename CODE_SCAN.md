# ScholarBot Code Scan (`scholarscan`)

> A project-specific code scanner, similar in spirit to SonarQube, that reads the code base
> line by line, reports what is wrong, and enforces `ARCHITECTURE.md`, `FRONTEND_ARCHITECTURE.md`
> and `CONVENTIONS.md`. It is a tool for developers **and** for the automation agent.

## 1. Goals and Non-Goals

**Goals**
1. Find bugs, security issues, and code smells with file/line/column and a clear explanation.
2. Enforce **our** rules (layering, money, Telegram, LLM, Khmer, migrations, i18n) that generic
   tools do not know.
3. Give one unified report (terminal, JSON/SARIF, Markdown, PR comments) and a pass/fail
   **quality gate**.
4. Be fast on a diff (seconds) and complete on the full repo (nightly).
5. Be usable by the AI agent: machine-readable output, stable rule IDs, suggested fixes.

**Non-goals**
- Rewriting a full multi-language parser or reinventing mature linters.
- Replacing human review. The scanner reports; people and the agent decide.

## 2. Key Design Decision: Hybrid, Not From Scratch

"Reading every line" is best done by layers, each doing what it is good at:

| Layer | Finds | Strength | Weakness |
|---|---|---|---|
| **L1 Existing analyzers** (wrapped) | Generic bugs, vulnerabilities, secrets, style | Mature, cheap, accurate | Don't know our rules |
| **L2 Custom rules** (AST, config) | Violations of our architecture and conventions | Deterministic, precise, free | Only what we encode |
| **L3 LLM review** | Logic flaws, missing idempotency, unclear code, weak tests | Understands intent | Costly, can be wrong |

Principle: **if a rule can be checked deterministically, do it in L1/L2. L3 only handles what
L1/L2 cannot**, and every L3 finding is marked as "needs human confirmation".

> Alternative: run self-hosted SonarQube Community for generic analysis and keep only L2/L3 in
> `scholarscan`. Choose this if you want dashboards and history without building them. Keep the
> finding schema (§5) compatible so either path works.

## 3. Architecture

```
            ┌──────────────┐
 git diff / │   Scheduler  │  CLI: scholarscan scan [--diff|--full]
 full repo ─►│  (selector)  │──► file inventory (language, module, hash, changed?)
            └──────┬───────┘
                   ▼
   ┌────────────────────────────────────────────────────────┐
   │ Analyzer runners (parallel, isolated, timeouts)        │
   │  L1: golangci-lint, govulncheck, gosec, gitleaks,      │
   │      ESLint, tsc, sqlfluff, hadolint                   │
   │  L2: Go analyzers (go/analysis), TS rules (ESLint      │
   │      plugin), Semgrep rules, SQL/migration checks,     │
   │      config/i18n/prompt checks                         │
   │  L3: LLM reviewer (risk-based, diff-based)             │
   └───────────────────────┬────────────────────────────────┘
                           ▼
        Normalizer → common Finding model (SARIF-compatible)
                           ▼
        Dedupe → baseline filter → suppression check → severity policy
                           ▼
        Quality gate  ──►  Reporters: terminal | JSON | SARIF | Markdown | PR comment | store
```

Runs as: local CLI (`make scan`), pre-commit/pre-push hook (diff mode), CI on every PR
(diff mode + gate), nightly full scan (all layers), and from the automation agent
(before commit).

## 4. Repository Layout

```
tools/scholarscan/
├── cmd/scholarscan/            # CLI entrypoint
├── internal/
│   ├── inventory/              # file discovery, language detection, module mapping, hashing
│   ├── runner/                 # executes analyzers with timeout, captures output
│   ├── analyzers/
│   │   ├── external/           # wrappers: golangci, gosec, govulncheck, gitleaks, eslint, tsc, sqlfluff
│   │   ├── gorules/            # custom go/analysis analyzers (SCH-GO-*)
│   │   ├── tsrules/            # custom ESLint plugin config / rules (SCH-TS-*)
│   │   ├── semgrep/            # YAML rules (SCH-SEC-*, SCH-TG-*, SCH-LLM-*)
│   │   ├── sqlrules/           # migration checks (SCH-DB-*)
│   │   └── repo/               # i18n, prompts, config, docs checks (SCH-REPO-*)
│   ├── llmreview/              # L3 reviewer: chunking, prompts, parsing, cost control
│   ├── findings/               # model, normalizer, fingerprint, dedupe, SARIF
│   ├── policy/                 # severities, quality gate, baseline, suppressions
│   ├── report/                 # terminal, json, sarif, markdown, pr-comment
│   └── store/                  # optional: SQLite/Postgres history (trend, new vs old)
├── rules/                      # rule metadata (id, title, rationale, fix guidance)
├── scholarscan.yaml            # project config (checked in)
└── testdata/                   # fixtures: bad code that MUST trigger each rule
```

Language: **Go** (same as the backend; best fit for `go/analysis`, `go/packages`, concurrency).

## 5. Finding Model

Every analyzer outputs the same structure (mappable 1:1 to SARIF):

```json
{
  "rule_id": "SCH-GO-004",
  "title": "Use clock interface instead of time.Now()",
  "severity": "major",
  "type": "convention",
  "confidence": "high",
  "layer": "L2",
  "file": "internal/modules/billing/service.go",
  "start_line": 88, "start_col": 10, "end_line": 88, "end_col": 20,
  "message": "billing.Service calls time.Now() directly; this makes renewal logic untestable.",
  "why": "CONVENTIONS.md §2: time comes from the clock interface.",
  "suggestion": "Inject clock.Clock and call s.clock.Now().",
  "snippet": "now := time.Now()",
  "fingerprint": "sha256(rule_id + file + normalized_snippet + enclosing_symbol)",
  "tags": ["billing", "testability"],
  "source": "gorules"
}
```

- **Severity**: `blocker | critical | major | minor | info`.
- **Type**: `bug | vulnerability | security-hotspot | code-smell | convention | test-gap`.
- **Confidence**: `high | medium | low` (L3 findings are never `high`).
- **Fingerprint** is stable across line shifts (uses the enclosing symbol and normalized
  snippet), so baselines and suppressions survive edits.

## 6. Layer 1: Wrapped Analyzers

| Area | Tool |
|---|---|
| Go bugs/style/complexity | `golangci-lint` (govet, staticcheck, errcheck, gocyclo, gocognit, revive, depguard, bodyclose, sqlclosecheck) |
| Go security | `gosec`, `govulncheck` |
| Secrets | `gitleaks` (also run on full git history nightly) |
| TS/React/Next.js | `eslint` (next, react-hooks, jsx-a11y, typescript-eslint), `tsc --noEmit` |
| SQL migrations | `sqlfluff` (Postgres dialect) |
| Docker/CI | `hadolint`, `actionlint` |
| Dependencies | `govulncheck`, `pnpm audit` / `osv-scanner` |
| Duplication | `jscpd` (threshold in config) |
| Metrics | `scc`/`gocyclo` for size and complexity |

Wrappers only: run the tool, parse its JSON/SARIF output, map to the Finding model, assign our
rule IDs and severities in `scholarscan.yaml`.

## 7. Layer 2: Custom Rules (the Project-Specific Value)

Each rule has an ID, rationale (link to the doc section), severity, a fixture that triggers it,
and a fixture that must **not** trigger it.

### 7.1 Architecture and layering (Go)
| ID | Rule | Severity |
|---|---|---|
| SCH-GO-001 | Layer direction: `controllers → services → repositories → models`; no upward or skipping imports (configured as an import matrix) | critical |
| SCH-GO-002 | A module must not import another module's repository/model/internal packages; only its service interface | critical |
| SCH-GO-003 | Provider SDKs / HTTP clients (payment, LLM, Telegram) only imported under `modules/*/adapters/` | critical |
| SCH-GO-004 | No `time.Now()` in business code; use the `clock` interface | major |
| SCH-GO-005 | `context.Context` must be the first parameter of exported service/repository methods | major |
| SCH-GO-006 | No global mutable state, no `init()` wiring | major |
| SCH-GO-007 | Controllers/handlers must not import `database/sql`, GORM, or repositories | critical |
| SCH-GO-008 | Errors must be wrapped with context or be `apperrors` types; no ignored errors | major |
| SCH-GO-009 | No `panic` outside `main` startup | major |
| SCH-GO-010 | Subscription status may only be assigned inside `billing` module services | blocker |

### 7.2 Money, payments, Telegram, LLM
| ID | Rule | Severity |
|---|---|---|
| SCH-PAY-001 | No `float32/float64` in money fields or arithmetic; use `kernel/money` | blocker |
| SCH-PAY-002 | Webhook handlers must verify the signature before reading the body fields | blocker |
| SCH-PAY-003 | Payment activation must verify amount and currency against the order | blocker |
| SCH-PAY-004 | Webhook/job processing must be idempotent (uses unique event/provider reference) | critical |
| SCH-PAY-005 | No card number / CVV fields or logging of raw payment payloads | blocker |
| SCH-TG-001 | Telegram handlers contain no SQL and no direct provider calls | critical |
| SCH-TG-002 | User-facing strings must come from `i18n/`, not string literals in handlers | major |
| SCH-TG-003 | Update handling must dedupe by `update_id` | critical |
| SCH-LLM-001 | LLM calls only via `LLMClient`/`Embedder`; no provider SDK elsewhere | critical |
| SCH-LLM-002 | No inline prompt strings; prompts load from `prompts/` with a version | major |
| SCH-LLM-003 | Every LLM call has timeout, max tokens, and writes an `llm_requests` record | major |
| SCH-LLM-004 | LLM output must not drive billing/access decisions or be executed | blocker |
| SCH-LLM-005 | No personal data or secrets interpolated into prompts | critical |

### 7.3 Database and migrations
| ID | Rule | Severity |
|---|---|---|
| SCH-DB-001 | Migration filename `NNNNNN_description.up.sql` with matching `.down.sql` | major |
| SCH-DB-002 | A merged (baseline) migration file was modified | blocker |
| SCH-DB-003 | Table/column naming: `snake_case`, plural tables, FK `<singular>_id` | major |
| SCH-DB-004 | Foreign key without an index or without explicit `ON DELETE` | major |
| SCH-DB-005 | New table missing `created_at`/`updated_at` | minor |
| SCH-DB-006 | Money column not `BIGINT amount_minor` + `currency` | critical |
| SCH-DB-007 | Destructive change (`DROP`, type change) without a `-- safe:` annotation | critical |
| SCH-DB-008 | Khmer text column without `_km` suffix | minor |
| SCH-DB-009 | Triggers/stored procedures without an ADR reference | major |

### 7.4 Khmer and Unicode
| ID | Rule | Severity |
|---|---|---|
| SCH-KM-001 | Truncating/slicing text by bytes or runes in user-facing code; use grapheme-aware helper | major |
| SCH-KM-002 | Hashing or storing Khmer text without NFC normalization | major |
| SCH-KM-003 | Blindly stripping zero-width characters | major |
| SCH-KM-004 | Splitting text on whitespace to "get words" in Khmer-handling code | minor |
| SCH-KM-005 | CSS: `letter-spacing`, `text-transform: uppercase`, or line-height < 1.6 on Khmer text styles | minor |
| SCH-KM-006 | Telegram message longer than 4096 chars without splitting | major |

### 7.5 Frontend (Next.js + Base UI)
| ID | Rule | Severity |
|---|---|---|
| SCH-TS-001 | `@base-ui/react` imported directly in an app (must use `@scholarbot/ui`) | major |
| SCH-TS-002 | `'use client'` in `page.tsx`/`layout.tsx` | major |
| SCH-TS-003 | Raw `fetch` in a component; must use `api-client` | major |
| SCH-TS-004 | Hard-coded user-facing string (not from i18n catalog) | major |
| SCH-TS-005 | Token stored in `localStorage`/`sessionStorage` | blocker |
| SCH-TS-006 | Server Action without Zod validation and auth check | critical |
| SCH-TS-007 | `dangerouslySetInnerHTML` or unsanitized Markdown/HTML rendering | critical |
| SCH-TS-008 | `NEXT_PUBLIC_*` variable that looks like a secret | blocker |
| SCH-TS-009 | Payment success inferred from a redirect/query param instead of backend order status | blocker |
| SCH-TS-010 | Business plan logic (`plan.code === ...`) instead of entitlements | major |

### 7.6 Repository hygiene
| ID | Rule | Severity |
|---|---|---|
| SCH-REPO-001 | New env var used in code but missing from `.env.example` | major |
| SCH-REPO-002 | New API route not present in OpenAPI | major |
| SCH-REPO-003 | Changed payment/billing/prompt code without matching test changes | major |
| SCH-REPO-004 | New i18n key present in `km` but missing in `en` (or vice versa) | minor |
| SCH-REPO-005 | Prompt file changed without a version bump | major |
| SCH-REPO-006 | Public API doc drift (handler signature vs OpenAPI) | minor |

### 7.6A Authorization and access control
| ID | Rule | Severity |
|---|---|---|
| SCH-AUTH-001 | Comparing role names or plan codes in business code (`role == "admin"`, `plan.code == ...`); use permissions/entitlements | major |
| SCH-AUTH-002 | Service use case, HTTP handler, bot handler, or job without a declared access rule / policy call | critical |
| SCH-AUTH-003 | Sensitive (**R**) action without an audit write in the same transaction | critical |
| SCH-AUTH-004 | Own-scope resource accessed without verifying ownership by the actor | critical |
| SCH-AUTH-005 | Permission string used in code but missing from the permission catalog (or catalog entry never used) | major |
| SCH-AUTH-006 | Route registered in OpenAPI without a security/permission annotation | major |
| SCH-AUTH-007 | Frontend route or Server Action without an auth/permission check | critical |

### 7.7 How a custom Go rule is built (example: SCH-GO-004)

Use `golang.org/x/tools/go/analysis`: it gives typed AST, so we match the real `time.Now`, not
text.

```go
package noclocknow

import (
	"go/ast"
	"go/types"

	"golang.org/x/tools/go/analysis"
	"golang.org/x/tools/go/analysis/passes/inspect"
	"golang.org/x/tools/go/ast/inspector"
)

var Analyzer = &analysis.Analyzer{
	Name:     "schgo004",
	Doc:      "SCH-GO-004: use the clock interface instead of time.Now()",
	Requires: []*analysis.Analyzer{inspect.Analyzer},
	Run:      run,
}

func run(pass *analysis.Pass) (any, error) {
	insp := pass.ResultOf[inspect.Analyzer].(*inspector.Inspector)
	insp.Preorder([]ast.Node{(*ast.CallExpr)(nil)}, func(n ast.Node) {
		call := n.(*ast.CallExpr)
		sel, ok := call.Fun.(*ast.SelectorExpr)
		if !ok || sel.Sel.Name != "Now" {
			return
		}
		id, ok := sel.X.(*ast.Ident)
		if !ok {
			return
		}
		if pkg, ok := pass.TypesInfo.Uses[id].(*types.PkgName); ok && pkg.Imported().Path() == "time" {
			pass.Reportf(call.Pos(), "use clock.Now() instead of time.Now()")
		}
	})
	return nil, nil
}
```

The runner applies it only to the packages in scope (config), skips `_test.go` and
`platform/clock`, and converts diagnostics to Findings with the rule's metadata.

For text-pattern rules across languages, use Semgrep YAML. For TypeScript, use an ESLint plugin
(AST-based) rather than regex. For import-direction rules, generate the import graph with
`go list -json ./...` and check it against the matrix in `scholarscan.yaml`.

## 8. Layer 3: LLM Review

Purpose: catch what static rules cannot (missing idempotency, race conditions, wrong state
transitions, confusing logic, weak tests, security reasoning, doc drift).

### 8.1 Pipeline
1. **Select**: diff mode reviews changed functions (plus callers/callees one hop); full mode
   reviews files ranked by risk score (§8.3).
2. **Chunk by symbol** (function/method/component), never arbitrary line ranges, using
   `go/ast` / tree-sitter. Each chunk includes its imports, type definitions it uses, and
   the relevant rules.
3. **Prompt** (versioned in `prompts/scan/`): the rules from `CONVENTIONS.md` relevant to the
   file's module, the code with line numbers, and a strict JSON output schema.
4. **Parse and validate** the JSON; drop findings whose line numbers or quoted snippets do not
   exist in the chunk (anti-hallucination check).
5. **Verify** (optional second pass, cheaper model): "is this finding real given the code?"
   Keep only confirmed ones.
6. **Normalize** to Finding with `layer: L3`, `confidence: medium|low`, and
   `needs_human_confirmation: true`.

### 8.2 Prompt contract (summary)
- Role: strict reviewer for ScholarBot (Go, Next.js, Postgres, Telegram, payments, LLM).
- Input: rules in scope, code with line numbers, file path, module name.
- Output: JSON array of findings `{rule_id|null, severity, start_line, end_line, message, why,
  suggestion, quoted_snippet}`; **no** prose; empty array if nothing is wrong.
- Constraints: only report issues you can point to by line; do not restate linter findings;
  do not invent APIs; prefer silence over speculation.

### 8.3 Risk-based selection (cost control)
Risk score = module weight (payments/billing/auth highest) + change size + complexity +
no-tests-nearby + recent bug history. Review top-N per run; always review changed code in
`billing`, `payments`, `telegram` webhook paths, `ai`, and migrations.

### 8.4 Safety and privacy
- Send only code, never `.env`, secrets, or data files; run gitleaks **before** L3 and redact
  matches.
- Respect an allowlist of paths; make L3 opt-in per environment.
- Log token usage and cost per run; enforce a budget in config; cache results by chunk hash so
  unchanged code is never re-reviewed.
- LLM findings never fail the build by themselves (see gate); they inform reviewers.

## 9. Baseline, Suppressions, and New-Code Policy

- **Baseline**: the first full scan on the existing code is saved (`scholarscan.baseline.json`).
  Later runs report only **new** findings, so teams are not blocked by legacy debt
  ("clean as you code").
- **Suppression**, only with a reason and an owner:
  - Go: `//scholarscan:ignore SCH-GO-004 reason="..." expires=2027-03-01`
  - TS: `// scholarscan-ignore SCH-TS-004 reason="..."`
  - SQL: `-- scholarscan:ignore SCH-DB-007 reason="..."`
- Suppressions without a reason, or past their expiry, become findings themselves
  (`SCH-REPO-900`).
- Suppressing `blocker` rules requires a second reviewer (checked in CI via CODEOWNERS).

## 10. Quality Gate

Fails the run (non-zero exit) if, on **new code**:
- any `blocker`, or
- any `critical` from L1/L2, or
- `major` count above the configured threshold, or
- coverage on changed lines below threshold (read from the coverage report), or
- new duplication above threshold, or
- a new dependency vulnerability of high/critical severity.

L3 findings are advisory by default; a team can promote specific L3 rules to gating once they
prove reliable (track precision, §13).

## 11. Configuration (`scholarscan.yaml`, excerpt)

```yaml
version: 1
scope:
  include: ["internal/**", "cmd/**", "web/**", "database/**", "prompts/**", "i18n/**"]
  exclude: ["**/*_gen.go", "**/node_modules/**", "web/**/.next/**", "**/testdata/**"]

modules:
  - { name: billing,  path: internal/modules/billing,  risk: 5 }
  - { name: payments, path: internal/modules/payments, risk: 5 }
  - { name: telegram, path: internal/modules/telegram, risk: 4 }
  - { name: ai,       path: internal/modules/ai,       risk: 4 }

layers:            # import matrix for SCH-GO-001
  controllers:  [services, requests, resources, apperrors, support]
  services:     [repositories, models, apperrors, support, platform]
  repositories: [models, apperrors, platform]

analyzers:
  golangci: { enabled: true, config: .golangci.yml }
  gosec:    { enabled: true }
  gitleaks: { enabled: true, full_history_nightly: true }
  eslint:   { enabled: true }
  semgrep:  { enabled: true, rules: tools/scholarscan/internal/analyzers/semgrep }
  llm:
    enabled: false           # opt-in
    model_tier: standard
    max_chunks_per_run: 40
    budget_usd_per_run: 2.00
    min_confidence: medium

severity_overrides:
  SCH-KM-004: info

gate:
  fail_on: [blocker, critical]
  max_new_major: 5
  min_changed_line_coverage: 80
```

## 12. CLI

```
scholarscan scan --diff origin/main        # fast, for pre-push and PRs
scholarscan scan --full                    # all files, all enabled layers
scholarscan scan --layer l1,l2             # skip LLM
scholarscan scan --path internal/modules/billing
scholarscan explain SCH-PAY-003            # rationale, bad/good example, how to fix
scholarscan baseline create                # snapshot current findings
scholarscan report --format sarif|json|md|terminal
scholarscan rules list                     # all rules and severities
scholarscan fix --rule SCH-GO-004 --dry-run   # only for rules with safe autofix
```

Terminal output groups by file, shows `file:line:col`, rule ID, severity, one-line message, the
code snippet, and the suggested fix. Exit codes: `0` pass, `1` gate failed, `2` tool error.

## 13. Quality of the Scanner Itself

- **Fixtures**: every rule has a "must trigger" and a "must not trigger" test in `testdata/`.
- **Golden tests** for report output and SARIF.
- **Precision tracking**: each finding can be marked `false_positive` or `accepted`; the store
  computes precision per rule. A rule below ~70% precision is downgraded or fixed.
- **LLM eval set**: known-bad code samples (with seeded bugs) and known-good code; measure recall
  and false-positive rate on every prompt or model change.
- **Performance budget**: diff scan under ~60 s in CI; full scan under ~10 min.

## 14. Integration Points

| Where | What runs | Blocks? |
|---|---|---|
| Local / pre-commit | L1+L2 on staged files | Yes (blocker/critical) |
| Pre-push | `--diff` L1+L2 | Yes |
| Pull request (CI) | `--diff` L1+L2 (+ L3 if enabled), SARIF upload, PR comment summary | Gate |
| Nightly | `--full` all layers, full-history secret scan, trend update | No (opens issues) |
| Automation agent | Runs `scholarscan scan --diff` before each commit; fixes `blocker/critical`; lists the rest under "Needs human review" in the run report | Agent policy |
| Release | `--full` and gate with zero new blockers/criticals | Yes |

PR comments: one summary comment (counts by severity, gate status) plus inline comments on the
changed lines, capped (for example 20) to avoid noise.

## 15. Storage (Optional, Phase 3)

SQLite locally or Postgres in CI/server:

```
scans            id, commit_sha, branch, mode (diff|full), started_at, duration_ms, gate_status
findings         id, scan_id, fingerprint, rule_id, severity, type, layer, file, start_line,
                 message, status (open|fixed|suppressed|false_positive|accepted), first_seen_scan_id
rule_stats       rule_id, runs, findings, false_positives, precision
llm_usage        id, scan_id, model, input_tokens, output_tokens, cost_micro_usd
```

Enables trend charts (debt over time), "new vs existing", per-module hotspots, and a small admin
page in the admin dashboard.

## 16. Build Plan

| Phase | Deliverable | Value |
|---|---|---|
| **1** | CLI skeleton, inventory, runner, Finding model, wrap `golangci-lint`, `gosec`, `gitleaks`, `eslint`, terminal + SARIF reports, baseline | Immediate, SonarQube-like feedback |
| **2** | L2 rules: layering matrix, provider-in-adapters, money/float, clock, migrations, i18n strings, `.env.example`, quality gate, CI + PR comments | Enforces our standards |
| **3** | Frontend and Khmer rules, Semgrep rules for Telegram/payment/LLM, store + trends, `explain`, safe autofix | Depth and learning loop |
| **4** | L3 LLM review (diff-based, risk-ranked, verified), eval set, budget controls | Logic-level feedback |
| **5** | Admin dashboard page, precision tracking, rule promotion workflow | Operational maturity |

Start with Phase 1 and 2; they give most of the value for the least risk.

## 17. Rules for Changing the Scanner

- A new rule needs: ID, rationale linked to a doc section, severity, fixtures (positive and
  negative), and documentation in `rules/`.
- Changing a rule's severity or gate threshold needs the same review as changing
  `CONVENTIONS.md`.
- When `CONVENTIONS.md` changes, update or add the matching rule in the same PR.
- The scanner scans itself in CI.

## 18. Debug and Diagnose Support (Skills)

Scanning finds known problem patterns; **debugging finds causes**. Two agent skills sit next to
the scanner (source in `skills/src/`, packaged as `.skill` files):

| Skill | Use it for |
|---|---|
| `scholarbot-scan-fix` | Run `scholarscan`/linters, triage by severity, fix root causes, handle suppressions, verify the gate, write the scan report |
| `scholarbot-debug` | Reproduce, gather evidence, form and test hypotheses, find the root cause, fix in the right layer with a regression test, write the debug report. Includes symptom playbooks for payments, subscriptions, Telegram, Mini App auth, LLM/retrieval, ingestion and Khmer text, database, jobs, Go runtime, and Next.js/Base UI |

How they connect:
- A finding with an unclear cause is handed from `scholarbot-scan-fix` to `scholarbot-debug`.
- Every debug report ends with **follow-ups**: a proposed new `scholarscan` rule (ID, rationale,
  fixture), a missing log/metric/alert, or a `CONVENTIONS.md` clarification. This is the
  learning loop that makes the scanner better over time.

Optional scanner features that support diagnosis (Phase 4+):
- `scholarscan diagnose --from-failure <test-output|stack-trace|log-file>`: collects the
  failing symbols, recent commits touching them, related findings, and relevant playbook
  sections into one context bundle for a human or the LLM reviewer (L3). Output is hypotheses
  with evidence, never an automatic fix.
- Finding-to-playbook links: each rule's metadata can reference a playbook section so
  `scholarscan explain <RULE_ID>` shows "how to investigate this class of problem".
- Failure clustering in the store: group repeated CI failures by fingerprint to surface flaky
  tests and recurring root causes.
