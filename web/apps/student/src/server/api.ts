import 'server-only'

import { createApiClient } from '@scholarbot/api-client'

import { getServerEnv } from '@/env'
import { readSessionToken } from './session'

/**
 * The server-side API client factory.
 *
 * Two clients, deliberately separate, because mixing them is a correctness bug:
 *
 * - {@link getPublicApiClient} is **anonymous** and cacheable. Catalog and plan
 *   reads use it, so their responses can be shared across students — attaching the
 *   session token would both defeat caching and risk leaking one student's
 *   identity into a cache entry. Its cache policy is applied by `unstable_cache`
 *   in the query modules (`lessons`/`lesson:<id>`/`plans` tags).
 * - {@link getUserApiClient} is **per-request** (`no-store`) and carries the
 *   student's httpOnly session token. Anything user-specific goes through it.
 *
 * `fetch` is handed to the shared client as an injected implementation rather than
 * being re-implemented here, so `@scholarbot/api-client` stays the only transport.
 */

/** Cache lifetime for catalog content, in seconds. */
export const CATALOG_REVALIDATE_SECONDS = 300

/** Cache lifetime for plan/pricing data, in seconds. */
export const PLANS_REVALIDATE_SECONDS = 600

export type ServerApiClient = ReturnType<typeof createApiClient>

function baseUrl(): string {
  return getServerEnv().API_BASE_URL
}

const CLIENT_HEADERS: Readonly<Record<string, string>> = {
  'X-Client': 'scholarbot-student-web',
}

/**
 * Anonymous client for public, cacheable content.
 *
 * No token getter and no `fetch` wrapper: caching is expressed once, with Next.js
 * cache tags, by the query modules that call it.
 */
export function getPublicApiClient(): ServerApiClient {
  return createApiClient({
    baseUrl: baseUrl(),
    headers: { ...CLIENT_HEADERS },
  })
}

/**
 * Client bound to the current request's session.
 *
 * Always `no-store`: user data (subscriptions, orders, usage, feedback) changes as
 * a result of backend events and must never be served from a cache.
 */
export function getUserApiClient(): ServerApiClient {
  return createApiClient({
    baseUrl: baseUrl(),
    fetchImpl: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    getToken: () => readSessionToken(),
    headers: { ...CLIENT_HEADERS },
  })
}

/**
 * Client for the auth exchange itself.
 *
 * Anonymous (there is no session yet) and `no-store` (a token response must never
 * be cached). Pass `token` only to revoke a session that was just issued.
 */
export function getAuthApiClient(token?: string): ServerApiClient {
  return createApiClient({
    baseUrl: baseUrl(),
    fetchImpl: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    ...(token ? { getToken: () => token } : {}),
    headers: { ...CLIENT_HEADERS },
  })
}
