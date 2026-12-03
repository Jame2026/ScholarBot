import { z } from 'zod';

/**
 * Zod schemas for user administration.
 *
 * The same schema backs the client form and the Server Action, so the browser
 * and the server agree on what is valid. A role/status change is a sensitive
 * action, so a **reason** is mandatory (min length) and is forwarded as the
 * account `note` — the backend records it in `audit_logs`.
 */

export const USER_REASON_MIN_LENGTH = 5;
export const USER_REASON_MAX_LENGTH = 500;

export const USER_ROLE_VALUES = ['student', 'staff', 'admin'] as const;
export const USER_STATUS_VALUES = ['active', 'blocked', 'deleted'] as const;

export const updateUserSchema = z.object({
  userId: z.string().min(1, 'validation.required'),
  role: z.enum(USER_ROLE_VALUES, 'validation.required'),
  status: z.enum(USER_STATUS_VALUES, 'validation.required'),
  reason: z
    .string()
    .trim()
    .min(USER_REASON_MIN_LENGTH, 'validation.minLength')
    .max(USER_REASON_MAX_LENGTH, 'validation.maxLength'),
  csrfToken: z.string().min(1, 'validation.required'),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const userRoleFilterSchema = z.enum(USER_ROLE_VALUES);
export const userStatusFilterSchema = z.enum(USER_STATUS_VALUES);
