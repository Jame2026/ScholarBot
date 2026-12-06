import { describe, expect, it } from 'vitest';

import { ASSIGNABLE_ROLES, changeRoleSchema } from './user-schemas';

const valid = {
  userId: '01JUSER',
  role: 'support',
  grant: true,
  reason: 'Joins the support rota',
  csrfToken: 'csrf',
};

describe('changeRoleSchema', () => {
  it('accepts a staff role change with a reason', () => {
    expect(changeRoleSchema.safeParse(valid).success).toBe(true);
  });

  it('only offers staff roles: student is implicit and owner is never granted from here', () => {
    expect(ASSIGNABLE_ROLES).toEqual(['support', 'content_editor', 'admin']);
    expect(changeRoleSchema.safeParse({ ...valid, role: 'student' }).success).toBe(false);
    expect(changeRoleSchema.safeParse({ ...valid, role: 'owner' }).success).toBe(false);
  });

  it('requires an audit reason of at least five characters', () => {
    expect(changeRoleSchema.safeParse({ ...valid, reason: ' ok ' }).success).toBe(false);
  });
});
