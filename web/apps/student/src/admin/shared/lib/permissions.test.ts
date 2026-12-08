import { describe, expect, it } from 'vitest';

import {
  assertCan,
  assertCanManageSensitiveActions,
  can,
  canManageSensitiveActions,
  PERMISSIONS,
  PermissionDeniedError,
  permissionsForRole,
  SENSITIVE_PERMISSIONS,
} from '@admin/shared/lib/permissions';

/**
 * The permission table is the second line of defence behind the proxy gate: every
 * Server Action re-checks it. These tests encode the product rule that `support`
 * is read-only and that money/content/channel mutations are admin-only.
 */
describe('permissionsForRole', () => {
  it('grants admins every permission', () => {
    expect(permissionsForRole('admin')).toHaveLength(PERMISSIONS.length);
    for (const permission of PERMISSIONS) {
      expect(can('admin', permission)).toBe(true);
    }
  });

  it('gives support read access only', () => {
    expect(can('support', 'view_dashboard')).toBe(true);
    expect(can('support', 'view_users')).toBe(true);
    expect(can('support', 'view_billing')).toBe(true);
    expect(can('support', 'view_content')).toBe(true);
    expect(can('support', 'view_operations')).toBe(true);
  });

  it('denies support every mutating permission', () => {
    expect(can('support', 'manage_users')).toBe(false);
    expect(can('support', 'manage_billing')).toBe(false);
    expect(can('support', 'manage_content')).toBe(false);
    expect(can('support', 'dispatch_channel_posts')).toBe(false);
  });

  it('denies everything without a role', () => {
    expect(can(null, 'view_dashboard')).toBe(false);
    expect(can(undefined, 'manage_billing')).toBe(false);
  });
});

describe('canManageSensitiveActions', () => {
  it('is true only for admins', () => {
    expect(canManageSensitiveActions('admin')).toBe(true);
    expect(canManageSensitiveActions('support')).toBe(false);
    expect(canManageSensitiveActions(null)).toBe(false);
  });

  it('treats every sensitive permission as admin-only', () => {
    for (const permission of SENSITIVE_PERMISSIONS) {
      expect(can('admin', permission)).toBe(true);
      expect(can('support', permission)).toBe(false);
    }
  });
});

describe('assertCan', () => {
  it('passes silently for an allowed permission', () => {
    expect(() => assertCan('admin', 'manage_billing')).not.toThrow();
  });

  it('throws a typed, non-leaky error for a denied permission', () => {
    expect(() => assertCan('support', 'manage_billing')).toThrow(PermissionDeniedError);
    try {
      assertCan('support', 'manage_billing');
    } catch (error) {
      expect(error).toBeInstanceOf(PermissionDeniedError);
      expect((error as PermissionDeniedError).code).toBe('forbidden');
      expect((error as PermissionDeniedError).permission).toBe('manage_billing');
    }
  });

  it('throws for a missing role', () => {
    expect(() => assertCan(undefined, 'view_dashboard')).toThrow(PermissionDeniedError);
  });
});

describe('assertCanManageSensitiveActions', () => {
  it('allows admins and rejects support', () => {
    expect(() => assertCanManageSensitiveActions('admin')).not.toThrow();
    expect(() => assertCanManageSensitiveActions('support')).toThrow(PermissionDeniedError);
  });
});
