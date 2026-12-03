import 'server-only';

import { createApiClient } from '@scholarbot/api-client';

import { getAdminApiBaseUrl } from '@/lib/env';
import { getSession, requireStaff } from '@/lib/session';
import type { SessionPayload } from '@/lib/session-cookie';

/**
 * Server-side API client (BFF).
 *
 * Every Server Component, Server Action and Route Handler talks to the backend
 * through this factory so three invariants hold everywhere:
 *  - the bearer token comes from the verified httpOnly session cookie only;
 *  - admin data is never cached (`no-store`), while revalidation tags are
 *    attached so a mutation can invalidate exactly what it touched;
 *  - one timeout, one base URL, one place to add request headers.
 */

export type ServerApiClient = ReturnType<typeof createApiClient>;

/** Revalidation tags, one per admin surface. Actions call `revalidateTag(tag)`. */
export const ADMIN_CACHE_TAGS = {
  users: 'admin:users',
  subscriptions: 'admin:subscriptions',
  orders: 'admin:orders',
  payments: 'admin:payments',
  lessons: 'admin:lessons',
  ingestion: 'admin:ingestion',
  channelPosts: 'admin:channel-posts',
  llmRequests: 'admin:llm-requests',
  feedback: 'admin:feedback',
  overview: 'admin:overview',
} as const;

export type AdminCacheTag = (typeof ADMIN_CACHE_TAGS)[keyof typeof ADMIN_CACHE_TAGS];

const REQUEST_TIMEOUT_MS = 15_000;

function createServerFetch(tags: readonly string[]): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const headers = new Headers(init?.headers);
    if (!headers.has('accept')) {
      headers.set('accept', 'application/json');
    }
    try {
      return await fetch(input, {
        ...init,
        headers,
        signal: init?.signal ?? controller.signal,
        // Admin data is per-user and never cacheable across sessions.
        cache: 'no-store',
        ...(tags.length > 0 ? { next: { tags: [...tags] } } : {}),
      });
    } finally {
      clearTimeout(timeout);
    }
  };
}

export function createServerApiClient(options: {
  token?: string | null;
  tags?: readonly string[];
}): ServerApiClient {
  return createApiClient({
    baseUrl: getAdminApiBaseUrl(),
    getToken: () => options.token ?? null,
    fetchImpl: createServerFetch(options.tags ?? []),
  });
}

/** Client with the current staff token, when a session exists (used by login/logout). */
export async function getServerApiClient(
  tags: readonly string[] = [],
): Promise<{ client: ServerApiClient; session: SessionPayload | null }> {
  const session = await getSession();
  return {
    client: createServerApiClient({ token: session?.token ?? null, tags }),
    session,
  };
}

/**
 * Client for authenticated screens. Re-checks the role even though the proxy
 * already gated the request: route handlers and actions are reachable in ways
 * the proxy matcher does not cover (e.g. direct RSC requests).
 */
export async function requireServerApiClient(
  tags: readonly string[] = [],
): Promise<{ client: ServerApiClient; session: SessionPayload }> {
  const session = await requireStaff();
  return {
    client: createServerApiClient({ token: session.token, tags }),
    session,
  };
}
