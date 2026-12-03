import 'server-only'

import { createApiClient } from '@scholarbot/api-client'

import { getServerEnv } from './env'
import { SESSION_COOKIE_NAME, readSessionToken } from './session'

/**
 * The single server-side API client factory.
 *
 * Every Server Component, Server Action and Route Handler goes through one of
 * the helpers below, which enforces the caching rules from
 * FRONTEND_ARCHITECTURE.md §4:
 *
 * - catalog content (grades/subjects/chapters/lessons/plans) is cacheable and
 *   tagged so a revalidation can target `lessons` or `lesson:<id>`;
 * - anything user-specific is `no-store` and never cached.
 *
 * `fetch` is wrapped rather than the client being forked: `@scholarbot/api-client`
 * stays the only transport, and Next.js still sees a normal `fetch` call it can
 * deduplicate and revalidate.
 */

type NextFetchInit = RequestInit & {
  next?: { revalidate?: number | false; tags?: string[] }
}

export type CachePolicy =
  | { readonly kind: 'tagged'; readonly revalidate: number; readonly tags: readonly string[] }
  | { readonly kind: 'no-store' }

/** User-specific data: never cached. */
export const NO_STORE: CachePolicy = { kind: 'no-store' }

/** Lesson catalog lists. */
export function lessonsCache(tags: readonly string[] = ['lessons']): CachePolicy {
  return { kind: 'tagged', revalidate: 300, tags }
}

/** A single lesson, tagged so it can be revalidated on publish. */
export function lessonCache(lessonId: string): CachePolicy {
  return { kind: 'tagged', revalidate: 300, tags: ['lessons', `lesson:${lessonId}`] }
}

/** Plan/pricing catalog (marketing + subscription screens). */
export function plansCache(): CachePolicy {
  return { kind: 'tagged', revalidate: 600, tags: ['plans'] }
}

function createPolicyFetch(policy: CachePolicy): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const nextInit: NextFetchInit = { ...init }

    if (policy.kind === 'no-store') {
      nextInit.cache = 'no-store'
    } else {
      nextInit.next = { revalidate: policy.revalidate, tags: [...policy.tags] }
    }

    return fetch(input, nextInit)
  }
}

export type ServerApiClient = ReturnType<typeof createApiClient>

/**
 * Creates an API client bound to the current request's session cookie.
 *
 * `getToken` is async and resolves lazily so this function stays synchronous;
 * the cookie store is only touched when a request actually needs a token.
 */
export function getServerApiClient(policy: CachePolicy = NO_STORE): ServerApiClient {
  const env = getServerEnv()

  return createApiClient({
    baseUrl: env.API_BASE_URL,
    fetchImpl: createPolicyFetch(policy),
    getToken: async () => readSessionToken(),
    headers: {
      'X-Client': 'scholarbot-student-web',
    },
  })
}

/** API client for anonymous endpoints (catalog before login, auth exchange). */
export function getAnonymousApiClient(policy: CachePolicy = NO_STORE): ServerApiClient {
  const env = getServerEnv()

  return createApiClient({
    baseUrl: env.API_BASE_URL,
    fetchImpl: createPolicyFetch(policy),
    headers: {
      'X-Client': 'scholarbot-student-web',
    },
  })
}

export { SESSION_COOKIE_NAME }
