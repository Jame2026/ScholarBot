import type { StaffRole } from '@admin/server/session-cookie';

/**
 * Role → permission table for the back office.
 *
 * The backend remains the authority (FRONTEND_ARCHITECTURE §6), but every
 * Server Action and Route Handler re-checks these permissions so a hijacked
 * client cannot reach a mutation endpoint it should not. `support` is
 * deliberately read-only: refunds, manual activation/cancel, publishing and
 * dispatching are privileged actions that must be attributable to an admin in
 * `audit_logs`.
 */
export const PERMISSIONS = [
  'view_dashboard',
  'view_users',
  'view_billing',
  'view_content',
  'view_operations',
  'manage_users',
  'manage_billing',
  'manage_content',
  'dispatch_channel_posts',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<StaffRole, readonly Permission[]> = {
  admin: PERMISSIONS,
  support: [
    'view_dashboard',
    'view_users',
    'view_billing',
    'view_content',
    'view_operations',
  ],
};

export function permissionsForRole(role: StaffRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function can(role: StaffRole | null | undefined, permission: Permission): boolean {
  if (!role) {
    return false;
  }
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** Permissions that mutate money, published content or external channels. */
export const SENSITIVE_PERMISSIONS: readonly Permission[] = [
  'manage_users',
  'manage_billing',
  'manage_content',
  'dispatch_channel_posts',
];

export function canManageSensitiveActions(role: StaffRole | null | undefined): boolean {
  return SENSITIVE_PERMISSIONS.every((permission) => can(role, permission));
}

export class PermissionDeniedError extends Error {
  readonly code = 'forbidden' as const;

  constructor(readonly permission: Permission) {
    super(`Role is missing permission "${permission}"`);
    this.name = 'PermissionDeniedError';
  }
}

/** Throws instead of returning a boolean, for the server-side call sites. */
export function assertCan(role: StaffRole | null | undefined, permission: Permission): void {
  if (!can(role, permission)) {
    throw new PermissionDeniedError(permission);
  }
}

export function assertCanManageSensitiveActions(role: StaffRole | null | undefined): void {
  if (!canManageSensitiveActions(role)) {
    throw new PermissionDeniedError('manage_billing');
  }
}
