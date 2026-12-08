import type { AdminUser } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';
import { isNotFoundError } from '@admin/shared/lib/errors';
import { toApiListParams, type UserListQuery } from '@admin/shared/lib/filters';

export interface UsersPage {
  users: AdminUser[];
  total: number;
  totalPages: number;
}

export async function listUsers(query: UserListQuery): Promise<UsersPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.users]);
  const response = await client.admin.users.list({ ...toApiListParams(query), role: query.role });
  return {
    users: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
  };
}

/** Returns `null` for a 404 so the route can call `notFound()`. */
export async function getUser(userId: string): Promise<AdminUser | null> {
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
