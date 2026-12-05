import type { AdminUser } from '@scholarbot/api-client';

/**
 * Feature-local types and helpers for user administration.
 *
 * UI-only shapes (row view models) live here so table components never grow
 * business logic, and so the same derivation is reused by the detail page.
 */

export type { AdminUser };

/** `first_name` + optional `last_name`, falling back to the public id. */
export function displayUserName(user: Pick<AdminUser, 'first_name' | 'last_name' | 'public_id'>): string {
  const full = [user.first_name, user.last_name].filter((part): part is string => Boolean(part));
  return full.length > 0 ? full.join(' ') : user.public_id;
}

/** The filter select options for the users list (values are API literals). */
export const USER_ROLE_OPTIONS = [
  { value: 'student', labelKey: 'roles.student' },
  { value: 'staff', labelKey: 'roles.staff' },
  { value: 'admin', labelKey: 'roles.admin' },
] as const;

export const USER_STATUS_OPTIONS = [
  { value: 'active', labelKey: 'users.status.active' },
  { value: 'blocked', labelKey: 'users.status.blocked' },
  { value: 'deleted', labelKey: 'users.status.deleted' },
] as const;
