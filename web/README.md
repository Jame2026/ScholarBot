# ScholarBot — Web monorepo

Next.js (App Router) + TypeScript + Base UI, a pnpm workspace that builds three
surfaces: the **student app** (Telegram Mini App + web app + public site), the
**admin dashboard**, and the shared packages they consume.

See [`../../FRONTEND_ARCHITECTURE.md`](../../FRONTEND_ARCHITECTURE.md) for the
design rationale and [`../../CONVENTIONS.md`](../../CONVENTIONS.md) for coding
rules. This file only covers day-to-day commands and the package contract.

## Layout

```
web/
├── apps/
│   ├── student/     # Mini App + student web app + public site ([locale] segments)
│   └── admin/       # staff back office (desktop-first, cookie session)
└── packages/
    ├── config/      # shared ESLint / tsconfig / PostCSS configuration
    ├── utils/       # money, Khmer-safe text, Intl formatting, guards
    ├── i18n/        # km + en message catalogs and locale helpers
    ├── ui/          # Base UI wrappers, design tokens, Storybook
    └── api-client/  # backend types, typed fetch client, SSE, MSW mocks
```

## Commands

| Command | Purpose |
|---|---|
| `pnpm install` | Install the whole workspace (one lockfile). |
| `pnpm dev` | Both apps on http://localhost:3001 (admin at `/admin`). |
| `pnpm dev:student` | Student app only on http://localhost:3001 |
| `pnpm dev:admin` | Admin dashboard only on http://localhost:3002 |
| `pnpm typecheck` | `tsc --noEmit` in every package (parallel). |
| `pnpm lint` | ESLint in every package. |
| `pnpm test` | Vitest unit tests in every package. |
| `pnpm test:e2e` | Playwright suites for both apps (fake backend only). |
| `pnpm storybook` | Storybook for `packages/ui` on port 6006. |
| `pnpm generate:api` | Regenerate API types from `docs/openapi/openapi.yaml`. |
| `pnpm check` | typecheck + lint + test, the local gate. |

## Package contract

Each package is consumed **only** through its root entrypoint
(`@scholarbot/<name>`); deep imports are rejected by ESLint. Packages ship
TypeScript source and are transpiled by Next through `transpilePackages`, so
there is no separate build step.

Apps must not import `@base-ui/react` directly — all primitives come from
`@scholarbot/ui`, which also owns the design tokens imported once per app as
`@scholarbot/ui/styles.css`.

## Environment

Both apps validate their environment at startup with Zod and fail fast. Copy
the relevant `.env.example` and fill in values; only `NEXT_PUBLIC_*` reaches the
browser. See each app's `lib/env.ts`.
