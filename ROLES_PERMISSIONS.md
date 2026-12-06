# ScholarBot: Roles and Permissions

> Companion to `ARCHITECTURE.md` (identity and admin modules). Legend: **[Proposed]** = my
> recommended default, please confirm or change. The catalog and role bundles are code in
> `backend/internal/kernel/authz`; this document and that package must change together.
> What is built and what is not: §11.

## 1. Answer in Short

**Launch with 5 human roles and 3 system principals.** Add up to 5 more roles later.

| # | Role | Who | When |
|---|---|---|---|
| 1 | `student` | Anyone using the bot, Mini App, or web app | Launch |
| 2 | `support` | Customer support staff | Launch |
| 3 | `content_editor` | Prepares and reviews lessons | Launch |
| 4 | `admin` | Operations and business admin | Launch |
| 5 | `owner` | Founder / super admin | Launch |
| S1 | `system:bot` | Telegram bot process | Launch |
| S2 | `system:worker` | Jobs, scheduler, ingestion, outbox relay | Launch |
| S3 | `system:webhook` | Payment gateway webhook caller (signature-verified) | Launch |
| 6 | `parent` | Parent or guardian of a student | Later (P6) |
| 7 | `content_reviewer` | Separate approver of lessons (split from editor) | Later, when the team grows |
| 8 | `finance` | Payments, refunds, reconciliation only | Later |
| 9 | `ai_engineer` | Prompts, evals, model settings | Later |
| 10 | `teacher` | Class or school accounts | Later, if schools are targeted |

## 2. Core Principles

1. **Role is who you are; entitlement is what you paid for.** "Free" or "Premium" is **not** a
   role. A `student` role holder gets features through plan **entitlements**
   (`ai_questions_per_day`, `channel_access`, ...). This keeps pricing changes out of the
   permission system.
2. **Permissions are the unit; roles are bundles of permissions.** Code checks permissions
   (`refund:create`), never role names.
3. **Least privilege.** Staff get only what their job needs. Start narrow, widen on request.
4. **Own-data scope for students.** Students can only act on their own records.
5. **Authorization lives in services** (policies), not only in routes. Controllers, bot
   handlers, and jobs all go through the same policy check.
6. **Sensitive actions need a reason and are audited**: refunds, manual subscription changes,
   role changes, reading student conversations, data export/deletion.
7. **Students are minors**: staff see the minimum personal data; reading conversation content
   is restricted and logged ("break-glass").
8. **Separation of duties** where money is involved: the person who creates a refund should not
   always be the one who approves a large one **[Proposed]**.

## 3. Permission Naming

Format: `resource:action`, optionally with scope suffix `:own` or `:any`.
Examples: `lesson:publish`, `subscription:read:own`, `refund:create`.

## 4. Permission Catalog

### 4.1 Student (own data, plus entitlement-controlled features)
| Permission | Meaning | Also requires |
|---|---|---|
| `profile:read:own`, `profile:update:own` | View/update own profile, grade, language | |
| `lesson:read` | Read published lessons | Entitlement for grade/subject scope |
| `tutor:ask` | Ask the AI tutor | Entitlement `ai_questions_per_day` (quota) |
| `conversation:read:own` | See own chat history | |
| `feedback:create` | Rate answers | |
| `subscription:read:own` | See own plan and renewal | |
| `order:create:own`, `order:read:own` | Start and view own checkout | |
| `subscription:cancel:own` | Cancel own subscription | |
| `progress:read:own`, `progress:update:own` | See own lesson progress; record a lesson opened or done | |
| `data:export:own`, `data:delete:own` | Request own data export or deletion | Privacy policy **[TBD]** |

### 4.2 Content and ingestion
| Permission | Meaning |
|---|---|
| `lesson:read:any` | Read drafts and published lessons |
| `lesson:create`, `lesson:update` | Edit lesson content |
| `lesson:review` | Approve or reject a draft |
| `lesson:publish`, `lesson:unpublish` | Make content live or hide it |
| `lesson:delete` | Delete lesson (restricted) |
| `ingestion:read` | View runs and skipped documents |
| `ingestion:run` | Start or retry an ingestion run |
| `catalog:manage` | Edit grades, subjects, curricula |

### 4.3 Users and support
| Permission | Meaning |
|---|---|
| `user:read` | See user records (personal fields masked) |
| `user:read:pii` | See unmasked personal data (restricted) |
| `user:update` | Edit profile fields such as grade |
| `user:suspend`, `user:unsuspend` | Block or restore access |
| `user:export`, `user:delete` | Handle privacy requests (restricted) |
| `conversation:read:any` | Read a student's AI conversation (break-glass, reason required) |

### 4.4 Billing and payments
| Permission | Meaning |
|---|---|
| `subscription:read:any` | View subscriptions and events |
| `subscription:grant` | Manually activate or extend (comp, goodwill) |
| `subscription:cancel:any` | Cancel on behalf of a user |
| `plan:manage`, `coupon:manage` | Create/edit plans, prices, entitlements, coupons |
| `order:read:any`, `payment:read` | View orders and payments |
| `refund:create` | Request a refund (reason required) |
| `refund:approve` | Approve a refund above the threshold **[Proposed]** |
| `reconciliation:run` | Trigger payment reconciliation |

### 4.5 Telegram and communication
| Permission | Meaning |
|---|---|
| `channel:manage` | Configure channels and access rules |
| `post:create`, `post:schedule` | Draft and schedule channel posts; `post:create` also lists the post queue |
| `post:publish` | Publish immediately |
| `broadcast:send` | Mass message to users (restricted) |

### 4.6 AI operations
| Permission | Meaning |
|---|---|
| `ai_usage:read` | View usage, cost, latency, feedback |
| `prompt:read` | View prompts and versions |
| `prompt:manage`, `prompt:publish` | Change and release prompts |
| `eval:run` | Run the Khmer evaluation set |
| `model_settings:manage` | Change provider, model, limits |

### 4.7 Platform administration
| Permission | Meaning |
|---|---|
| `dashboard:read` | View the staff dashboard overview (counts only) |
| `role:read`, `role:assign` | See roles; grant or revoke non-admin roles |
| `role:assign:admin` | Grant or revoke the `admin` and `owner` roles (owner only) |
| `audit:read` | View audit log |
| `feature_flag:manage` | Toggle features |
| `settings:manage` | System settings |
| `webhook:inspect` | View raw webhook events (secrets redacted) |

### 4.8 System principals
| Principal | Permissions |
|---|---|
| `system:bot` | `profile:*:own` on behalf of linked users, `lesson:read`, `tutor:ask`, `order:create:own`, `post` delivery; acts **as** the user for quota/entitlement checks, never as staff |
| `system:worker` | Ingestion write, embedding jobs, outbox relay, scheduled posts, renewal/expiry transitions through `billing.Service`, reconciliation |
| `system:webhook` | Only: submit a signature-verified payment event for processing. No read access |

## 5. Role to Permission Matrix

Legend: ✓ = allowed, **R** = allowed with reason + audit entry, — = not allowed,
**own** = only own records, **M** = masked personal data.

| Permission group | student | support | content_editor | admin | owner |
|---|---|---|---|---|---|
| Own profile, lessons, lesson progress, tutor, orders, subscription | ✓ own | ✓ own | ✓ own | ✓ own | ✓ own |
| `dashboard:read` | — | ✓ | ✓ | ✓ | ✓ |
| `data:export:own` / `data:delete:own` | ✓ own | — | — | — | — |
| `lesson:read:any`, `lesson:create/update` | — | read | ✓ | ✓ | ✓ |
| `lesson:review`, `lesson:publish/unpublish` | — | — | ✓ | ✓ | ✓ |
| `lesson:delete`, `catalog:manage` | — | — | — | ✓ | ✓ |
| `ingestion:read` | — | — | ✓ | ✓ | ✓ |
| `ingestion:run` | — | — | ✓ | ✓ | ✓ |
| `user:read` | — | ✓ M | — | ✓ M | ✓ |
| `user:read:pii` | — | — | — | R | ✓ |
| `user:update`, `user:suspend` | — | ✓ | — | ✓ | ✓ |
| `user:export`, `user:delete` | — | — | — | R | R |
| `conversation:read:any` | — | R | — | R | R |
| `subscription:read:any`, `order:read:any`, `payment:read` | — | ✓ | — | ✓ | ✓ |
| `subscription:grant` | — | — (until the cap is set, §7) | — | R | R |
| `subscription:cancel:any` | — | R | — | R | R |
| `plan:manage`, `coupon:manage` | — | — | — | ✓ | ✓ |
| `refund:create` | — | — (until the cap is set, §7) | — | R | R |
| `refund:approve` (above threshold) | — | — | — | — | R |
| `reconciliation:run` | — | — | — | ✓ | ✓ |
| `post:create/schedule` | — | — | ✓ | ✓ | ✓ |
| `post:publish`, `channel:manage` | — | — | — | ✓ | ✓ |
| `broadcast:send` | — | — | — | R | R |
| `ai_usage:read`, `prompt:read` | — | — | — | ✓ | ✓ |
| `prompt:manage/publish`, `eval:run`, `model_settings:manage` | — | — | — | ✓ | ✓ |
| `role:read` | — | — | — | ✓ | ✓ |
| `role:assign` | — | — | — | R (non-admin roles) | R |
| `role:assign:admin` | — | — | — | — | R |
| `audit:read` | — | — | — | ✓ | ✓ |
| `feature_flag:manage`, `settings:manage` | — | — | — | ✓ | ✓ |
| `webhook:inspect` | — | — | — | ✓ | ✓ |

### Later roles (permission sets)
| Role | Permissions |
|---|---|
| `parent` | Own profile; read-only linked student's progress and subscription; pay and manage the subscription for the linked student; no access to the student's conversations unless policy allows **[TBD]** |
| `content_reviewer` | `lesson:read:any`, `lesson:review`, `lesson:publish/unpublish`; editors lose `lesson:publish` (four-eyes review) |
| `finance` | `order:read:any`, `payment:read`, `refund:create`, `refund:approve`, `reconciliation:run`, `plan:manage`, `coupon:manage`; no user PII beyond what payments need |
| `ai_engineer` | `ai_usage:read`, `prompt:*`, `eval:run`, `model_settings:manage`; no billing, no PII |
| `teacher` | Class roster and aggregate progress for assigned students only; content read |

## 6. Account Rules

- A person can hold **several roles** (for example `content_editor` + `support`); permissions
  are the union.
- Staff roles (`support`, `content_editor`, `admin`, `owner`) **require two-factor
  authentication** **[Proposed]** and use the admin cookie session only.
- Only `owner` can create or remove `admin`; `admin` can manage lower roles.
- Keep at least two owners to avoid lockout **[Proposed]**.
- Students are never given staff roles on the same account unless an owner assigns it
  explicitly and audited.
- Role assignment, permission changes, and every **R** action write an `audit_logs` row
  (actor, action, subject, reason, before/after).
- Suspended users keep data but lose all permissions except `data:export:own`.

## 7. Limits and Guardrails (policy checks beyond role)

- `support`: manual subscription grants capped (for example 7 days), refunds capped
  (for example under a small amount) **[TBD values]**.
- `refund:approve` required when amount exceeds the threshold or for repeated refunds.
- Rate limits per role on sensitive endpoints; alerts on unusual use (many PII reads, many
  conversation reads, bulk exports).
- Break-glass reads (`conversation:read:any`, `user:read:pii`) require a free-text reason, are
  time-limited, and are visible to the owner in the audit log.
- Tutor quota and channel access come from **entitlements**, enforced in services, never from
  role names.

## 8. Data Model

```
roles               id, code (UNIQUE), name_en, name_km, is_system, created_at, updated_at
permissions         id, code (UNIQUE, e.g. 'refund:create'), description, is_sensitive
role_permissions    role_id, permission_id                       UNIQUE (role_id, permission_id)
user_roles          user_id, role_id, granted_by, granted_at, expires_at NULL
                                                                 UNIQUE (user_id, role_id)
staff_security      user_id, mfa_enabled, mfa_secret_ref, last_login_at
```

- The **permission catalog is defined in code** (versioned, reviewed) and synced to
  `permissions` by a seeder; roles and their bundles live in the database so admins can adjust
  non-system roles without a deploy.
- `users.role` is removed in favor of `user_roles` (a person can have more than one role).
- System principals are not rows in `users`; they are service identities configured in code.

## 9. Enforcement in Code

- The actor carries its resolved permission set. Services call
  `actor.Permissions.Require(authz.RefundCreate)` first; routes declare
  `middleware.RequirePermission(authz.X)`.
- The catalog lives in the shared kernel (`internal/kernel/authz`) rather than per module, so
  every module and the HTTP layer can name permissions without importing each other.
- Controllers and bot handlers only translate identity to an `Actor`; **no role-name checks
  in business code** (`if role == "admin"` is a scanner violation).
- Tests: a matrix test per role asserting allowed and denied permissions; regression tests for
  every **R** action (reason required, audit written).
- `scholarscan` rule proposals: `SCH-AUTH-001` role-name comparison in business code,
  `SCH-AUTH-002` service method for a sensitive action without a policy call,
  `SCH-AUTH-003` sensitive action without an audit write.

## 10. Open Questions

1. Do parents get their own accounts at launch, or only students (payment via the student's
   Telegram)?
2. Are schools or teachers a target customer? If yes, plan `teacher` and organization scoping
   earlier.
3. Refund and manual-grant limits (amounts and days) for `support` and `admin`?
4. Is two-factor authentication feasible for all staff at launch (TOTP)?
5. Retention and deletion policy for student conversations (affects `conversation:read:*` and
   `data:delete:own`)?
6. Who is the `owner` and who is the backup owner?

## 11. Implementation Status (2026-12-06)

**Built**
- Permission catalog and the five system role bundles in `backend/internal/kernel/authz`, with a
  matrix test per role (`authz_test.go`).
- `roles` and `user_roles` tables (migration `000010_rbac`). `users.role` is gone; existing
  admins and support staff kept their role, and everyone holds `student`.
- Login resolves a user's current roles (expired grants excluded) into a permission set on the
  actor.
- Every authenticated route declares a permission (`middleware.RequirePermission`); the admin
  service checks again for refund, manual grant, staff cancel, publish/unpublish,
  suspend/unsuspend and role changes, and writes an audit row for each.
- Password login for every user: `POST /api/v1/auth/login` with an email or phone number
  (migration `000011_user_credentials`, bcrypt). Login only authenticates; the session carries the
  permissions of the user's roles and each route checks its own. The admin web app opens only for
  sessions holding `dashboard:read`. Logins are created by an operator with `go run ./cmd/account`
  (password from `ACCOUNT_PASSWORD` or stdin), never by a seeder file. No password reset, lockout
  or self sign-up yet; the route is rate-limited by IP.
- Role grant/revoke endpoints: `PUT|DELETE /admin/v1/users/{userId}/roles/{role}` with a reason.
  `admin` and `owner` need `role:assign:admin`; `student` cannot be revoked; the last owner
  cannot be removed. The last-owner check locks the holders, so two owners cannot
  remove each other at once. Audit rows record the roles before and after; a grant or revoke that
  changes nothing writes no row.
- `/api/v1/me` returns `roles` and `permissions`; `role` stays as the highest role held for
  clients that predate multiple roles.

**Deviations from §8**
- `permissions` and `role_permissions` tables are not created: all roles are system roles whose
  bundles live in code, so a second copy in the database could only drift. Add them together
  with admin-editable custom roles.
- Added `dashboard:read` and `role:assign:admin` (§4.7) so the overview and the owner-only rule
  are permission checks rather than role-name checks.
- Support does not hold `subscription:grant` or `refund:create` until the caps in §7 are decided.

**Deploy notes**
- Migration `000010_rbac` creates no owner: existing admins stay `admin`. Until someone is made
  `owner` (`BootstrapAdmin`, or an `INSERT INTO user_roles` by the deployer), nobody can grant or
  revoke `admin`.
- Its down migration is lossy: `owner` becomes `admin`, `content_editor` becomes `student`.

**Open decision**
- §6 "Students are never given staff roles on the same account unless an owner assigns it
  explicitly" conflicts with every user holding `student` as the base role: today an admin can
  grant `support` or `content_editor` to any account. Either staff accounts drop `student`, or
  staff grants need `role:assign:admin`.

**Not built yet**
- System principals (`system:bot`, `system:worker`, `system:webhook`) as identities; the bot,
  worker and webhooks still call services directly.
- Staff 2FA (`staff_security`), PII masking for `user:read`, break-glass reads with reasons.
- Support caps, refund approval threshold (`refund:approve`), per-role rate limits and alerts.
- Role list endpoint (`role:read`), time-bound grants through the API (`expires_at` exists in the
  table only).
- Audit rows are written after the action, not in the same transaction (also true of the
  older refund and subscription actions).
- The bootstrap owner grant logs a warning but writes no audit row.
- Repository integration tests for `role_repository.go` (CONVENTIONS §14 asks for testcontainers;
  the repo has no testcontainers setup yet). The SQL was checked by hand against PostgreSQL 16.
- `scholarscan` rules `SCH-AUTH-001`…`007` (specified in `CODE_SCAN.md`).
- Admin dashboard still gates UI on `session.role`; it should use `permissions` from `/api/v1/me`.
