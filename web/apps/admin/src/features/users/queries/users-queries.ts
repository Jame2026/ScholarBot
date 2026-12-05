import type { AdminUser, AdminUserDetail } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/server/api';
import { toApiListParams, type UserListQuery } from '@/shared/lib/filters';

/**
 * Server-side user queries.
 *
 * Reads happen in Server Components through the BFF client: no client-side
 * fetch, no loading flash, and the bearer token never reaches the browser.
 * `no-store` + a revalidation tag is applied by `createServerFetch`.
 */

export interface UsersPage {
  users: AdminUser[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
}

export async function listUsers(query: UserListQuery): Promise<UsersPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.users]);
  const response = await client.admin.users.list(toApiListParams(query));
  return {
    users: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
    page: response.meta.page,
    perPage: response.meta.per_page,
  };
}

/** Returns `null` for a 404 so the route can call `notFound()`. */
export async function getUser(userId: string): Promise<AdminUserDetail | null> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.users]);
  try {
    return await client.admin.users.get(userId);
  } catch (error) {
    if (isNotFoundError(error)) {
      return null;
    }
    throw error;
  }
}

function isNotFoundError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const candidate = error as { status?: unknown; code?: unknown };
  return candidate.status === 404 || candidate.code === 'not_found';
}
