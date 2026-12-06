# ScholarBot — agent instructions

Cross-tool guidance for AI agents and automation working in this repository. The rules
themselves live in the normative documents; this file tells you where they are and which
skills to use.

## Read before changing code

1. [`ARCHITECTURE.md`](ARCHITECTURE.md) — backend: processes, modules, schema, payments, LLM, ingestion.
2. [`FRONTEND_ARCHITECTURE.md`](FRONTEND_ARCHITECTURE.md) — Next.js monorepo, Base UI, Mini App, i18n.
3. [`CONVENTIONS.md`](CONVENTIONS.md) — the rules every contributor follows.
4. [`CODE_SCAN.md`](CODE_SCAN.md) — the `scholarscan` quality gate and its rule catalog.
5. [`ROLES_PERMISSIONS.md`](ROLES_PERMISSIONS.md) — roles, the permission catalog, and who may do what.
6. The glossary for the context you are in: [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md).

## Commands

```bash
cd backend && make check   # gofmt + go vet + lint + unit tests (backend gate)
cd backend && make test    # unit tests
cd backend && make test-integration   # real PostgreSQL via testcontainers
cd backend && make scan    # scholarscan: the quality gate (scans backend/ and web/)
cd web && pnpm check       # typecheck + lint + tests (frontend gate)
```

## Agent skills

### Issue tracker

Issues live in GitHub Issues at `Jame2026/ScholarBot` (uses the `gh` CLI). See
`docs/agents/issue-tracker.md`.

### Domain docs

Multi-context: `GLOSSARY-MAP.md` indexes a backend glossary at the root and a frontend
glossary under `web/`; system-wide decisions live in `docs/adr/`. See `docs/agents/domain.md`.

## Engineering skills installed in `.agents/skills/`

| Skill | Use it when |
|---|---|
| `implement` | Building a feature or fix end to end. |
| `tdd` | Driving a change test-first (red → green), or designing where tests belong. |
| `code-review` | Reviewing a branch or WIP diff against standards **and** spec. |
| `codebase-design` | Deciding a module's interface, where a seam goes, or how to deepen a shallow module. |
| `improve-codebase-architecture` | Auditing the codebase for architectural drift. |
| `domain-modeling` | Sharpening `GLOSSARY*.md` or writing an ADR. |
| `grilling` | Stress-testing a plan or decision before committing to it. |
| `setup-matt-pocock-skills` | Re-configuring issue tracker / glossary layout. |

## Project skills

| Skill | Use it when |
|---|---|
| `scholarbot-scan-fix` | Running `scholarscan` and the linters, triaging findings, fixing them properly. |
| `scholarbot-debug` | Diagnosing a bug, failing test, or unclear finding. Root cause before patch. |

## Hard rules for automation

These are non-negotiable and are enforced by `CONVENTIONS.md` §17 and the `scholarscan` gate:

- **Never commit to `main`.** Work on a branch; use Conventional Commits with a scope.
- **Never call real payment or LLM providers** from tests. Use the fake gateway and
  `ai.FakeClient`.
- **Never weaken the gate** — do not edit `scholarscan.yaml` thresholds, linter configs, or
  delete tests to get green. If a rule is wrong, propose a rule change in the report.
- **Never print secrets.** If one is found, treat it as an incident: remove it, flag rotation.
- **Payment, subscription-state, access-control, and migration changes need tests and a second
  reviewer**; list them under "Needs human review" in your run report.
- **End every automated run with a report**: items processed, created/updated/skipped, code or
  schema changes, failures, and open questions (`CONVENTIONS.md` §17.10).
