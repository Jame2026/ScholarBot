# frontend

The vocabulary of the ScholarBot frontend: the Next.js monorepo under `web/`.
Read this before naming anything in an issue, a test, an ADR, or a commit.

Terms that describe the **wire contract** (`amount_minor`, `entitlements`, `public_id`) are
defined in the [backend glossary](../GLOSSARY.md). This file records how the frontend *consumes*
them, and the words that are specific to the client.

## Surfaces and apps

| Term | Meaning | Avoid |
|---|---|---|
| **surface** | One of three: the **student app**, the **public site** (a route group inside the student app), and the **admin dashboard** (an `/admin` section of the same app). | "site", "portal", "frontend" |
| **student app** | `web/apps/student` — Mini App + web app + public site + admin dashboard, one Next.js app on one process. | "client app", "webapp" |
| **admin dashboard** | `web/apps/student/src/app/admin` (routes) and `web/apps/student/src/admin` (everything else) — mounted at `/admin`, kept under its own `@admin/*` import alias and a separate session cookie so its code and auth model stay isolated from student pages even though it shares the process. | "backoffice" (used loosely), "CMS" |
| **Mini App** | The Telegram WebView entry at `/[locale]/miniapp`. Client-heavy; the Telegram SDK loads dynamically and never on the server. | "telegram app", "TMA" |
| **public site** | The `(marketing)` route group: landing, pricing, legal, payment result. Static/ISR. | "marketing site" |

## Architecture

| Term | Meaning | Avoid |
|---|---|---|
| **route** | A file under `app/` (`page.tsx`, `layout.tsx`, `route.ts`). Stays thin: composes feature components, fetches data, sets metadata. | "view", "screen" |
| **feature** | A folder `features/<name>/` with `components/`, `hooks/`, `actions/`, `queries/`, `schemas/`, `types.ts`, `index.ts`. Features import each other **only** through `index.ts`. | "module" (that is a backend word), "domain" |
| **package** | A workspace package under `web/packages/`: `config`, `utils`, `i18n`, `ui`, `api-client`. Consumed only through its root export. | "library", "shared code" |
| **design system** | `@scholarbot/ui`: Base UI wrappers, design tokens, Storybook. Apps never import `@base-ui/react` directly. | "component library", "UI kit" |
| **wrapper** | A component in `packages/ui` that composes Base UI parts, applies Tailwind and tokens, and exposes a small typed API. | "shim", "adapter" (backend word) |
| **server component** | The default. Fetches through the server-side API client. | "SSR component", "RSC page" |
| **client component** | A component with `'use client'`, pushed as low in the tree as possible. | "client page", putting it on a `page.tsx` |
| **Server Action** | A mutation in `features/*/actions/`, named `<verb><noun>Action`, Zod-validated, auth re-checked. | "API call", "endpoint" |
| **query hook** | A TanStack Query hook named `use<Resource><Action>`, with keys defined once per feature. | "fetcher", "loader" |

## Contracts and state

| Term | Meaning | Avoid |
|---|---|---|
| **api-client** | `@scholarbot/api-client`: generated types, typed fetch, SSE helper, MSW mocks. The only way to reach the backend. | raw `fetch`, `axios` |
| **envelope** | The backend response shape `{ data, meta }`. | "payload", "body" |
| **error code** | The stable `error.code` (`quota_exceeded`, `not_found`) that the UI maps to a localized message. | showing `error.message` to a student |
| **entitlement** | The capability set the UI **reads** from `GET /me/entitlements`. The UI never re-implements plan logic. | `plan.code === 'pro'` (`SCH-TS-010`) |
| **session cookie** | The `httpOnly`, `Secure`, `SameSite` cookie that lets Server Components call the backend. | "auth token", storing a token in `localStorage` |
| **memory token** | The Mini App's bearer token, held in a module variable for the document's lifetime and dropped on reload. | "cached token", persisting it anywhere |
| **initData** | Telegram's signed launch payload. Trusted only after the backend verifies it; `initDataUnsafe` is never used for identity. | reading `initDataUnsafe` for identity |
| **order status** | The backend's `GET /orders/{id}` result. The **only** proof of payment. | a redirect, a return URL, a query param (`SCH-TS-009`) |

## Khmer and i18n

| Term | Meaning | Avoid |
|---|---|---|
| **catalog** | A message catalog (`km`, `en`) in `@scholarbot/i18n`, keyed `feature.area.element`. | "translations", inline strings |
| **key** | An i18n key path such as `checkout.plan.selectTitle`. | "label", "text id" |
| **Khmer rules** | Body line-height ≥ 1.6, no `letter-spacing`, no `text-transform: uppercase`, truncate with CSS `line-clamp` never by character count. | `truncate(str, 20)`, `.toUpperCase()` on Khmer |
| **grapheme** | The unit for any programmatic shortening, via `@scholarbot/utils`. | `slice`, `substring` |

## Naming traps

- **feature** vs **package** — a feature is app-local; a package is shared and published to the
  workspace. Moving code from one to the other is an architectural change, not a refactor.
- **wrapper** vs **feature component** — the wrapper knows nothing about ScholarBot's domain; the
  feature component knows nothing about Base UI.
- **public site** vs **student app** — same Next.js app, different route group. A change to the
  pricing page is a public-site change even though it lives in the student app.
