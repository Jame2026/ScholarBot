import type { AdminUser } from '@scholarbot/api-client';

import { USER_ROLES } from '@admin/shared/lib/filters';

export type { AdminUser };

export function displayUserName(user: Pick<AdminUser, 'display_name' | 'public_id'>): string {
  return user.display_name.trim() || user.public_id;
}

/** Highest role first, so chips read owner → admin → … → student. */
export function sortRoles(roles: readonly string[]): string[] {
  const rank = (role: string) => {
    const index = USER_ROLES.indexOf(role as (typeof USER_ROLES)[number]);
    return index === -1 ? -1 : index;
  };
  return roles.slice().sort((a, b) => rank(b) - rank(a));
}

export const USER_ROLE_OPTIONS = USER_ROLES.map((role) => ({ value: role, role }));

export const USER_STATUS_OPTIONS = [
  { value: 'active', labelKey: 'ui.status.active' },
  { value: 'blocked', labelKey: 'ui.status.blocked' },
  { value: 'deleted', labelKey: 'ui.status.deleted' },
] as const;
