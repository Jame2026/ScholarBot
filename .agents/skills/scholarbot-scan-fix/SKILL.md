---
name: scholarbot-scan-fix
description: Run the ScholarBot code scanner (scholarscan) and linters, triage the findings, fix them properly, and report what remains. Use this skill whenever the user or an automation run asks to scan, review, lint, check quality, "run scholarscan", fix SonarQube-style issues, clear the quality gate, address review findings, check conventions compliance, or before committing or opening a pull request in the ScholarBot repo. Also use it when CI fails on a quality gate or a scholarscan rule ID (SCH-GO-*, SCH-PAY-*, SCH-TG-*, SCH-LLM-*, SCH-DB-*, SCH-KM-*, SCH-TS-*, SCH-REPO-*) appears. If a finding's root cause is unclear, switch to the scholarbot-debug skill.
---

# ScholarBot Scan and Fix

Purpose: get an honest picture of code quality, fix what is really wrong, and never game the
gate. Rules come from `CONVENTIONS.md`; the scanner is described in `CODE_SCAN.md`.

## 1. Run the scan

Preferred (when `scholarscan` is installed):

```bash
scholarscan scan --diff origin/main --format json > scan.json     # changed code, fast
scholarscan scan --full --format json > scan-full.json            # full repo (nightly/explicit)
scholarscan scan --path <dir>                                     # focused
```

Fallback if the tool is not available yet (say so in the report):

```bash
cd backend && make lint test
golangci-lint run ./...
go vet ./... && govulncheck ./...
gitleaks detect --no-banner
pnpm -C web lint && pnpm -C web tsc --noEmit
```

Do not run LLM-layer review unless it is enabled in `scholarscan.yaml` and a budget is set.

## 2. Triage

1. Group findings by **severity** (`blocker > critical > major > minor > info`), then by rule ID,
   then by module.
2. Only act on **new** findings (not in the baseline) unless the task says "clean up".
3. For each rule you have not seen, run `scholarscan explain <RULE_ID>` or read the rule
   rationale and the linked `CONVENTIONS.md` section before touching code.
4. **L3 (LLM) findings are hypotheses.** Verify against the actual code and tests before
   changing anything. If wrong, mark `false_positive` with a reason; do not "fix" imaginary bugs.
5. If the cause of a finding is unclear (race, intermittent failure, data issue), use the
   `scholarbot-debug` skill first.

## 3. Fix order and approach

1. **Blockers and criticals first** (secrets, money as float, missing webhook signature check,
   provider SDK outside adapters, layer violations, `localStorage` tokens, destructive
   migrations). Treat any leaked secret as an incident: remove it, flag that it must be
   rotated, and never print it.
2. Then majors, then minors/info if in scope.
3. Fix the **cause**, in the layer that owns the rule. Examples:
   - `SCH-GO-004` (time.Now): inject the `clock` interface; update tests to use a fake clock.
   - `SCH-GO-002` (cross-module import): call the other module's service interface instead.
   - `SCH-PAY-001` (float money): switch to `kernel/money` and `amount_minor`.
   - `SCH-TG-002` / `SCH-TS-004` (hard-coded strings): add i18n keys in `km` **and** `en`.
   - `SCH-DB-004` (FK without index): new migration, never edit an old one.
   - `SCH-KM-001` (byte/rune truncation): use the grapheme-aware helper.
4. Prefer small, separate commits per rule or per module. No unrelated refactors.
5. Use `scholarscan fix --rule <ID> --dry-run` only for rules marked safe-autofix, and review
   the diff.
6. Add or update **tests** when a fix changes behavior; payment, billing, and access-control
   fixes always need tests.

## 4. Suppression (last resort)

Allowed only when the finding is a true false positive or an accepted, documented trade-off:

```go
//scholarscan:ignore SCH-GO-004 reason="clock package implementation itself" expires=2027-03-01
```
- A reason is mandatory; add an expiry for temporary cases.
- Never suppress `blocker` findings without human approval; list them under "Needs human review".
- **Never** weaken `scholarscan.yaml`, the gate thresholds, linter configs, or delete tests to
  get green. If a rule is wrong, propose a rule change in the report instead.

## 5. Verify

1. Re-run the same scan command; confirm the targeted findings are gone and no new ones appeared.
2. Run `make lint test` in `backend/` (and frontend tests if `web/` changed).
3. Confirm the quality gate status.

## 6. Report (exact structure)

```
## Scan report
**Scope:** diff vs origin/main | full | path ...   **Tools:** scholarscan vX / fallback linters
**Gate:** pass | fail (reason)
**Before → after:** blockers a→b, critical c→d, major e→f, minor g→h

### Fixed
- SCH-XXX-000 file:line: what was wrong, what changed, test added

### Suppressed (with reason and expiry)
- ...

### False positives (L3 or tool)
- ...

### Needs human review
- Findings not fixed, risky changes (payments/billing/auth/migrations), unclear rules, or
  anything that needed a judgment call

### Proposed rule or convention changes
- ...
```

## 7. Boundaries

- Do not touch payment, subscription-state, or access-control logic beyond what a finding
  requires, and then add tests.
- Do not call real payment or LLM providers; use fakes.
- Never commit secrets or print them in reports.
- Work on a branch; never commit to `main`.
