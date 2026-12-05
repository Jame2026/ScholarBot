# Glossary Map

This repo has **two domain contexts** with different vocabulary. Read the glossary for the
context you are working in.

| Context | Root | Glossary | Covers |
|---|---|---|---|
| **backend** | `/` | [`GLOSSARY.md`](GLOSSARY.md) | Go modular monolith: `cmd/`, `internal/`, `database/`, `prompts/`, `i18n/`, `docs/openapi/` |
| **frontend** | `web/` | [`web/GLOSSARY.md`](web/GLOSSARY.md) | Next.js monorepo: `web/apps/{student,admin}`, `web/packages/*` |

## Rules

1. **System-wide decisions** (constraining both contexts) live in [`docs/adr/`](docs/adr/).
   Context-scoped decisions live beside the context.
2. **Normative documents are not glossaries.** `ARCHITECTURE.md`,
   `FRONTEND_ARCHITECTURE.md`, `CONVENTIONS.md`, and `CODE_SCAN.md` state *requirements*.
   The glossaries state *what words mean and which synonyms to avoid*.
3. When naming things in issues, test names, or ADRs, use the glossary's term. If the term you
   need is missing, that is a signal to run `/domain-modeling` rather than to invent one.
4. The two contexts share a **wire contract** (`docs/openapi/openapi.yaml`). A term that appears
   in JSON (`amount_minor`, `entitlements`, `public_id`) is defined in the backend glossary and
   must not be redefined in the frontend one — the frontend glossary only records how the
   frontend *consumes* it.

## Consumer rules for skills

See [`docs/agents/domain.md`](docs/agents/domain.md). In short: read the relevant glossary before
exploring, proceed silently if one is missing, and flag contradictions with an existing ADR
instead of silently overriding it.
