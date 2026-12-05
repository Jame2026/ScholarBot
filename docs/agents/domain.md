# Domain Docs

How the engineering skills consume this repo's domain documentation when exploring the
codebase.

## Before exploring, read these

- **`GLOSSARY-MAP.md`** at the repo root: it points at one `GLOSSARY.md` per context. Read each
  one relevant to the topic.
- **`docs/adr/`**: system-wide decisions. Read ADRs that touch the area you're about to work in.
- **`<context>/docs/adr/`**: context-scoped decisions, where they exist.

If any of these files don't exist, **proceed silently**. Don't flag their absence and don't
suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and
`/improve-codebase-architecture`) creates them lazily when terms or decisions actually get
resolved.

## Layout: multi-context

This is a **multi-context** repo. The backend and the frontend are separate contexts with
genuinely different vocabulary, and they already have separate normative documents.

```
/
├── GLOSSARY-MAP.md                    ← index of contexts
├── GLOSSARY.md                        ← backend context (Go, modules, DB, payments, LLM)
├── docs/
│   ├── adr/                           ← system-wide decisions (0001-0003 today)
│   ├── openapi/openapi.yaml
│   └── agents/                        ← these consumer rules
├── backend/                           ← backend context source (Go module)
└── web/
    ├── GLOSSARY.md                    ← frontend context (Next.js, Mini App, design system)
    ├── apps/{student,admin}/
    └── packages/{ui,api-client,i18n,utils,config}/
```

Contexts:

| Context | Root | Glossary | Scope |
|---|---|---|---|
| **backend** | `backend/` (`cmd/`, `internal/`, `database/`, `prompts/`, `i18n/`) | `GLOSSARY.md` | Go modular monolith: modules, services, repositories, migrations, payments, Telegram, LLM, ingestion |
| **frontend** | `web/` | `web/GLOSSARY.md` | Next.js monorepo: routes, features, packages, Base UI wrappers, Mini App |

A decision that constrains both (for example a provider abstraction that both the API and the
Mini App must honour) belongs in **`docs/adr/`**, not in a context glossary.

## Normative documents are not glossaries

`ARCHITECTURE.md`, `FRONTEND_ARCHITECTURE.md`, `CONVENTIONS.md`, and `CODE_SCAN.md` are **rules**,
not vocabulary. Read them for requirements. Read the glossaries for what a word means and
which synonyms to avoid. When the two disagree about terminology, the glossary wins on naming
and the normative document wins on behaviour — flag the conflict.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a
test name), use the term as defined in the relevant `GLOSSARY.md`. Don't drift to synonyms the
glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing
language the project doesn't use (reconsider) or there's a real gap (note it for
`/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently
overriding:

> _Contradicts ADR-0002 (GORM over sqlc), but worth reopening because…_

## Naming traps specific to this repo

These pairs look interchangeable and are not; each glossary records the distinction:

- **entitlement** vs **plan** — access is decided by entitlements; `plan.code == "pro"` is banned
  (`SCH-TS-010`).
- **order** vs **payment** vs **subscription** — an order is an intent, a payment is a gateway
  attempt, a subscription is the access right.
- **lesson** vs **lesson section** vs **lesson chunk** — content, structure, and retrieval unit
  respectively.
- **prompt version** vs **template** — the file in `prompts/` and its versioned identifier
  recorded on every `llm_requests` row.
