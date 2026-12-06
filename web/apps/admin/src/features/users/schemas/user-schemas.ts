import { z } from 'zod';

/**
 * Role changes are access-control changes: each needs a reason, which the
 * backend writes to `audit_logs`. The backend also enforces who may grant what
 * (`role:assign`); the dashboard only offers staff roles. `student` is every
 * account's base role and `owner` is never granted from the console.
 */

export const USER_REASON_MIN_LENGTH = 5;
export const USER_REASON_MAX_LENGTH = 500;

export const ASSIGNABLE_ROLES = ['support', 'content_editor', 'admin'] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const changeRoleSchema = z.object({
  userId: z.string().min(1, 'validation.required'),
  role: z.enum(ASSIGNABLE_ROLES, 'validation.required'),
  grant: z.boolean(),
  reason: z
    .string()
    .trim()
    .min(USER_REASON_MIN_LENGTH, 'validation.minLength')
    .max(USER_REASON_MAX_LENGTH, 'validation.maxLength'),
  csrfToken: z.string().min(1, 'validation.required'),
});

export type ChangeRoleInput = z.infer<typeof changeRoleSchema>;
