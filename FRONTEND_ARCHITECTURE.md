# ScholarBot Frontend Architecture

> Companion to `ARCHITECTURE.md` (backend) and `CONVENTIONS.md`.
> Stack: **Next.js (App Router) + TypeScript + Base UI**, in a pnpm monorepo under `web/`.
> Telegram remains the primary student channel; web surfaces complement it.
> Always check the current Next.js and Base UI docs before upgrading or adding components.

## 1. Surfaces

| Surface | Users | Purpose | Rendering |
|---|---|---|---|
| **Student app** | Students | Browse lessons, ask the AI tutor, manage subscription, checkout, progress | Telegram **Mini App** + normal browser |
| **Public site** (route group inside the student app) | Visitors, parents | Landing, pricing, terms/privacy, payment result pages | Static / ISR, SEO, Khmer + English |
| **Admin dashboard** | Staff, support | Content review, users, subscriptions, payments, ingestion runs, channel posts, LLM usage and feedback | Separate Next.js app, desktop-first |

Admin is a **separate app** so its code, auth model, and bundle are isolated from students.
Telegram bot flows stay in the backend (`modules/telegram`); the Mini App opens from a bot button
for rich screens.

## 2. Stack

| Concern | Choice |
|---|---|
| Framework | Next.js App Router, React Server Components by default |
| Language | TypeScript (`strict`); no `any` without a comment |
| UI primitives | **Base UI** (`@base-ui/react`): headless, unstyled, accessible components |
| Styling | Tailwind CSS + CSS variables (design tokens); Base UI state via `data-*` attributes |
| Server data | Server Components with a server-side API client (cache + revalidation tags) |
| Client data | TanStack Query for interactive screens (tutor chat, checkout polling) |
| Forms | React Hook Form + Zod (Base UI `Field`/`Form` parts for accessible markup) |
| Tables | TanStack Table (Base UI has no data table) |
| API types | Generated from backend OpenAPI (`openapi-typescript`) |
| i18n | `next-intl` (or equivalent): `km` default, `en` |
| Telegram | `@telegram-apps/sdk`, loaded client-side only |
| Tests | Vitest, Testing Library, MSW, Playwright |
| Quality | ESLint (Next config), Prettier, `tsc --noEmit`, Storybook for `packages/ui` |

## 3. Repository Structure

pnpm workspaces + Turborepo. Two Next.js apps, shared packages. Paths use `src/`; aliases:
`@/*` → the app's `src/*`, shared code via `@scholarbot/*`.

```
web/
├── apps/
│   ├── student/                          # Mini App + web app + public site
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── [locale]/
│   │   │   │   │   ├── (marketing)/      # static/ISR: landing, pricing, legal
│   │   │   │   │   │   ├── page.tsx
│   │   │   │   │   │   ├── pricing/page.tsx
│   │   │   │   │   │   └── legal/[slug]/page.tsx
│   │   │   │   │   ├── (auth)/login/page.tsx
│   │   │   │   │   ├── (app)/            # authenticated student routes
│   │   │   │   │   │   ├── layout.tsx    # app shell (nav, session gate)
│   │   │   │   │   │   ├── lessons/
│   │   │   │   │   │   │   ├── page.tsx                       # grades/subjects
│   │   │   │   │   │   │   └── [subjectId]/[chapterId]/[lessonId]/page.tsx
│   │   │   │   │   │   ├── tutor/page.tsx
│   │   │   │   │   │   ├── subscription/page.tsx
│   │   │   │   │   │   ├── checkout/[orderId]/page.tsx
│   │   │   │   │   │   └── profile/page.tsx
│   │   │   │   │   ├── (miniapp)/tg/     # Mini App bootstrap (client-heavy)
│   │   │   │   │   │   ├── layout.tsx
│   │   │   │   │   │   └── start/page.tsx   # handles startapp deep links
│   │   │   │   │   ├── layout.tsx  error.tsx  loading.tsx  not-found.tsx
│   │   │   │   ├── api/                  # thin Route Handlers (BFF)
│   │   │   │   │   ├── auth/{login,logout,telegram}/route.ts
│   │   │   │   │   ├── tutor/stream/route.ts          # SSE proxy
│   │   │   │   │   └── health/route.ts
│   │   │   │   ├── manifest.ts  sitemap.ts  robots.ts
│   │   │   ├── features/                 # one folder per business capability
│   │   │   │   ├── lessons/  tutor/  subscription/  checkout/  profile/  auth/
│   │   │   │   └── <feature>/
│   │   │   │       ├── components/       # feature UI (client or server)
│   │   │   │       ├── hooks/            # use-*.ts (client)
│   │   │   │       ├── queries/          # server data loaders + query options
│   │   │   │       ├── actions/          # Server Actions (*-action.ts)
│   │   │   │       ├── schemas/          # Zod schemas
│   │   │   │       ├── lib/              # pure feature logic
│   │   │   │       ├── types.ts
│   │   │   │       └── index.ts          # the ONLY public entry
│   │   │   ├── widgets/                  # composed blocks used by routes
│   │   │   │   └── app-shell/  lesson-reader/  plan-picker/  # combine several features
│   │   │   ├── shared/                   # app-local, feature-agnostic
│   │   │   │   ├── components/  hooks/  lib/  constants/
│   │   │   ├── server/                   # `import 'server-only'`
│   │   │   │   ├── api.ts                # server API client (forwards cookie)
│   │   │   │   ├── session.ts  headers.ts  csp.ts
│   │   │   ├── providers/                # query, theme, telegram, toast providers
│   │   │   ├── i18n/                     # routing.ts, request.ts, navigation.ts
│   │   │   ├── styles/globals.css        # imports tokens from @scholarbot/ui
│   │   │   ├── env.ts                    # Zod-validated env (server/public split)
│   │   │   └── middleware.ts             # locale + auth redirect (follow current Next naming)
│   │   ├── public/                       # icons, static assets
│   │   ├── e2e/                          # Playwright specs and page objects
│   │   └── next.config.ts  tsconfig.json  package.json
│   └── admin/                            # same skeleton, no (marketing)/(miniapp)
│       └── src/features/
│           ├── users/  subscriptions/  orders-payments/  plans/  lessons-review/
│           ├── ingestion/  channels-posts/  llm-usage/  feedback/  audit-log/
├── packages/
│   ├── ui/                               # @scholarbot/ui: the only place Base UI is imported
│   │   └── src/
│   │       ├── primitives/               # thin Base UI wrappers, one folder each
│   │       │   └── button/  dialog/  popover/  select/  combobox/  tabs/  tooltip/
│   │       │       menu/  toast/  field/  input/  checkbox/  switch/  accordion/  progress/
│   │       │       # each: <name>.tsx, <name>.stories.tsx, <name>.test.tsx, index.ts
│   │       ├── patterns/                 # composites built from primitives
│   │       │   └── data-table/  empty-state/  page-header/  form-field/
│   │       │       confirm-dialog/  money-text/  khmer-text/  qr-card/  chat-bubble/
│   │       ├── tokens/                   # colors, spacing, radius, motion, typography (CSS vars)
│   │       ├── styles/                   # base.css, khmer.css (line-height, no letter-spacing)
│   │       ├── hooks/  lib/cn.ts
│   │       └── index.ts
│   ├── api-client/                       # @scholarbot/api-client
│   │   └── src/
│   │       ├── generated/schema.d.ts     # from OpenAPI (do not edit)
│   │       ├── core/                     # fetcher, errors, idempotency, request-id
│   │       ├── endpoints/                # lessons.ts, billing.ts, orders.ts, tutor.ts, admin/*
│   │       ├── query-keys.ts
│   │       ├── react/                    # TanStack Query hooks (client entry)
│   │       └── server/                   # server-side helpers (server entry)
│   ├── i18n/                             # @scholarbot/i18n
│   │   └── src/messages/{km,en}/{common,lessons,tutor,billing,checkout,admin,errors}.json
│   ├── telegram/                         # @scholarbot/telegram: SDK wrapper, useTelegram, theme bridge
│   ├── utils/                            # money, khmer (graphemes, NFC), date (Asia/Phnom_Penh), guards
│   ├── testing/                          # MSW handlers from OpenAPI, factories, Khmer fixtures
│   └── config/                           # eslint, tsconfig, prettier, tailwind preset
├── turbo.json  pnpm-workspace.yaml  package.json  .env.example
```

### Dependency rules (enforced by lint)

```
app/ (routes)  →  widgets  →  features  →  shared  →  @scholarbot/* packages
```
- Routes in `app/` stay thin: fetch, compose widgets/features, set metadata.
- A feature never imports another feature. Cross-feature composition happens in `widgets/` or
  in the route.
- `shared/` never imports `features/` or `widgets/`.
- Packages never import from apps; `ui` never imports `api-client`.
- Only `packages/ui` imports `@base-ui/react`.
- Only `server/` and files marked `server-only` read secrets or cookies directly.
- Enforce with `eslint-plugin-boundaries` or `dependency-cruiser` and mirror as scholarscan
  rules (SCH-TS-*).

### File naming
`kebab-case` for all files and folders (`lesson-card.tsx`, `use-lesson.ts`,
`create-order-action.ts`); component and type names stay `PascalCase`. Avoids case-sensitivity
bugs between macOS and Linux CI.

## 4. Layering and Rendering Rules

`route (page/layout) → feature components → hooks / server queries / actions → api-client → backend`

- **Server Components by default.** Add `'use client'` only for interactivity, and push the
  boundary as low in the tree as possible.
- **Server data** (lessons, plans, admin tables) is fetched in Server Components via the
  server-side API client. Use `revalidate`/tags: lesson content is cacheable; user-specific data
  is not.
- **Client data** (tutor chat, checkout status polling, Mini App screens) uses TanStack Query in
  client components. No raw `fetch` in components; always go through `api-client`.
- **Mutations** use Server Actions (browser/admin) or `api-client` hooks (Mini App). Every action
  validates input with Zod and re-checks auth; the backend remains the authority.
- Secrets and server-only code import `server-only`; only `NEXT_PUBLIC_*` values reach the client.
- Business rules (pricing, entitlements, quotas) live in the backend. The UI reads
  entitlements and never re-implements plan logic.

## 5. Base UI Usage (`packages/ui`)

Base UI provides behavior and accessibility, **not styling**. Rules:

1. **Apps never import `@base-ui/react` directly.** They import wrapped components from
   `@scholarbot/ui` (Button, Dialog, Select, Combobox, Tabs, Popover, Tooltip, Toast, Accordion,
   Field/Input, Checkbox, Switch, Menu, ...).
2. Each wrapper composes Base UI parts (`Dialog.Root/Trigger/Popup/...`), applies Tailwind classes
   and tokens, and exposes a small, typed API. Style state with Base UI `data-*` attributes
   (e.g. `data-[open]`, `data-[disabled]`) instead of JS-driven class toggling.
3. Use the `render` prop for polymorphism (e.g. render a Base UI button as a Next.js `Link`)
   instead of nesting interactive elements.
4. Anything Base UI does not offer (data table, date picker, charts, rich-text editor) is a
   separate, deliberately chosen library, wrapped inside `packages/ui` too.
5. Overlay components (Dialog, Popover, Select) require correct portal/stacking setup in the
   root layout; test them inside the Telegram WebView.
6. Every wrapper has a Storybook story covering default, disabled, error, loading, and Khmer
   text; mobile-first with touch targets of at least 44px.
7. Base UI is evolving: pin the version, read release notes before upgrading, and keep the
   wrapper layer so API changes are fixed in one place.

## 6. Authentication and Sessions

- **Mini App**: client sends Telegram `initData` to `POST /api/v1/auth/telegram-webapp`; the
  backend validates the signature and returns a short-lived token. Keep it **in memory**;
  re-authenticate from `initData` on reload. Never trust `initDataUnsafe` for identity.
- **Student web (browser)**: Telegram Login or a one-time code sent by the bot; the Next.js Route
  Handler stores the session in an `httpOnly`, `Secure`, `SameSite` cookie so Server Components
  can call the backend on the user's behalf.
- **Admin**: cookie session, role checks in middleware/proxy **and** in every Server Action and
  Route Handler; CSRF protection on mutations; no Mini App auth path.
- Never store tokens in `localStorage`. Route guards only improve UX; the backend enforces
  permissions.

## 7. Khmer Typography and i18n

- `km` is the default locale (`/km/...`), `en` secondary; locale routing via `[locale]` segment.
- All user-facing text lives in catalogs with keys like `checkout.plan.selectTitle`. No
  hard-coded strings in components.
- Fonts through `next/font` (self-hosted Khmer font, e.g. Noto Sans Khmer or Kantumruy Pro),
  `display: swap`, only needed weights, plus a system Khmer fallback.
- Khmer rendering rules in tokens:
  - Body line height at least **1.6** (stacked vowels/subscripts clip otherwise).
  - No `letter-spacing`, no `text-transform: uppercase` on Khmer.
  - Truncate with CSS (`line-clamp`), never by character count; if code must shorten text, use
    grapheme-aware helpers from `packages/utils`.
  - Do not assume spaces between words; avoid word-based wrapping or counting logic.
- Format numbers, dates, and currency with `Intl` using `km-KH` and `Asia/Phnom_Penh`.
- Lesson content renders from structured sections (text, example, exercise, summary); never
  inject raw HTML from the backend.

## 8. Telegram Mini App Integration

- Mini App routes are client-heavy: load the Telegram SDK in a client component (dynamic import,
  no SSR), expose `useTelegram()` for theme, viewport, user language, `MainButton`, `BackButton`,
  haptics.
- Map Telegram `BackButton` to the Next.js router; deep links (`startapp` parameter) route to
  lesson, plan, or checkout screens.
- Use Telegram `themeParams` for light/dark; fall back to system preference outside Telegram.
- Respect safe areas and viewport changes; test inside Telegram on iOS and Android.
- Anything unavailable outside Telegram has a browser fallback or is hidden.

## 9. Key Feature Designs

### 9.1 Lesson reader
Grade → subject → chapter → lesson navigation. Lesson pages are Server Components with
cached data; sections render in order; reading progress saves via a small client component;
large-text option; offline cache of recently read lessons (see §12).

### 9.2 AI tutor chat
- Client component with input, message list, typing indicator, per-message feedback, and
  **source links** to the lessons used.
- Answers are asynchronous: send the question, receive the answer via SSE (proxied through a
  Route Handler if needed) or short polling; show timeout and error states in Khmer.
- Show remaining daily quota from entitlements; at the limit, show the upgrade path.
- Render model output as sanitized Markdown only.

### 9.3 Subscription and checkout
- Plans page is server-rendered from `plans`, `plan_prices`, and entitlements; prices come from
  `amount_minor` + `currency` via the shared money helper.
- Checkout: create order → show payment link or **QR** → poll `GET /orders/{id}` until
  `paid`/`failed`/`expired`. Success is **only** what the backend reports, never a redirect or
  return URL.
- Handle expiry, retry, and "I already paid" states.
- No card data ever touches our frontend; hosted gateway pages or QR flows only.

### 9.4 Admin dashboard
Server-rendered tables with server-side pagination, filters, and sorting (TanStack Table for
presentation); detail pages for user, subscription, order/payment, ingestion run, lesson review
(draft → published), channel posts, LLM request log and feedback. Sensitive actions (refunds,
manual activation) require a confirm dialog with a reason; the backend writes `audit_logs`.

## 10. Errors and Loading

- Every route segment has `loading.tsx` (skeleton), an empty state, and `error.tsx` with a retry
  action; a global error boundary reports to monitoring and shows a friendly Khmer message.
- Map backend error `code` values to localized messages; never show raw backend text.
- Use Suspense boundaries around slow data so pages stream.

## 11. Performance (Low-End Android, Slow Networks)

- Prefer Server Components and static/ISR pages to keep client JS small; initial client JS budget
  for student routes **under ~150 KB gzipped**, checked in CI (bundle analyzer).
- Lazy-load heavy admin charts and editors; dynamic-import the Telegram SDK.
- `next/image` with explicit sizes; `next/font` subsetting; no layout shift.
- Service worker (e.g. Serwist) for the student app: cache the shell and recently read lessons,
  with a clear offline state.
- Test with Lighthouse on a throttled mobile profile and on a real low-end device.
- Hosting: pick a region/CDN with good latency to Cambodia and verify real-user numbers.

## 12. Accessibility

- Rely on Base UI's accessible behavior; do not override roles/ARIA without reason.
- Keyboard navigation, visible focus, WCAG AA contrast, reduced-motion support.
- Khmer screen-reader labels; do not rely on color alone for state.

## 13. Security

- Strict CSP (nonce-based) set in middleware/headers; sanitize any rendered Markdown.
- No secrets in client bundles; `server-only` for server modules; environment validated at
  startup with Zod.
- Validate all input with Zod in forms, Server Actions, and Route Handlers.
- Treat Telegram `initData` as untrusted until verified by the backend.
- Analytics are anonymized; never send student questions or personal data to third parties.

## 14. Testing

- Unit: hooks, utilities, Zod schemas (Vitest). Components: Testing Library by behavior.
- API mocking with MSW using generated OpenAPI types so mocks cannot drift.
- Playwright e2e: login, lesson read, ask tutor (fake LLM backend), checkout with sandbox
  gateway, admin refund flow; include a Telegram-WebView-sized viewport run.
- Khmer fixtures (long text, stacked diacritics, numerals) and visual checks for clipping.

## 15. Conventions Summary

- Files and folders `kebab-case`; exported component/type names `PascalCase`; hooks `useThing` in `use-thing.ts`.
- One component per file; exported `Props` type; named exports except `page`/`layout`/`error`.
- `'use client'` only where needed; never in `page.tsx`/`layout.tsx` unless unavoidable.
- Server Actions live in `features/*/actions/` and end with `Action` (`createOrderAction`).
- Query hooks `use<Resource><Action>`; query keys defined once per feature.
- i18n keys `feature.area.element` in lower camelCase segments.
- Imports: apps use `@scholarbot/ui`, `@scholarbot/api-client`; no deep imports into packages.
- Conventional Commits with scope (`feat(student): add checkout QR screen`); UI PRs include
  Khmer screenshots at a mobile viewport.

## 16. Build, CI, Deploy

- CI: install → `tsc` → lint → unit tests → build → bundle-size check → Playwright on UI PRs.
- Deploy options: Node/Docker (`output: 'standalone'`) behind a CDN, or a managed platform;
  decide in an ADR based on latency to Cambodia, cost, and ops capacity.
- Environments mirror the backend: `local`, `staging` (sandbox payments, test bot), `production`.
- The Mini App URL registered with the Telegram bot must be HTTPS and environment-specific.
- The API is on a separate origin with strict CORS, or the same domain via reverse proxy.

## 17. Backend Contract Needs

- OpenAPI spec published from `docs/openapi` on every backend change.
- `POST /api/v1/auth/telegram-webapp` (Mini App login) and a browser login flow.
- `GET /api/v1/me`, `GET /api/v1/me/subscription`, `GET /api/v1/me/entitlements`.
- `GET /api/v1/orders/{id}` for payment status polling.
- SSE (or polling) endpoint for AI answers.
- CORS config plus cookie/CSRF support for admin and browser sessions.
- Consistent error codes that map to localized messages.
