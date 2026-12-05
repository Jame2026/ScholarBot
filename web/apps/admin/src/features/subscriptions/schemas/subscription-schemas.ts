import { z } from 'zod';

/**
 * Zod schemas for manual subscription management.
 *
 * Manual activation is a sensitive billing action: it grants paid access without a
 * payment, so it requires an explicit plan and a **reason** that the backend
 * records in `audit_logs`. The same schema validates the client form and the
 * Server Action.
 */

export const SUBSCRIPTION_REASON_MIN_LENGTH = 5;
export const SUBSCRIPTION_REASON_MAX_LENGTH = 500;

const reasonSchema = z
  .string()
  .trim()
  .min(SUBSCRIPTION_REASON_MIN_LENGTH, 'validation.minLength')
  .max(SUBSCRIPTION_REASON_MAX_LENGTH, 'validation.maxLength');

const csrfSchema = z.string().min(1, 'validation.required');

export const activateSubscriptionSchema = z.object({
  subscriptionId: z.string().min(1, 'validation.required'),
  planId: z.string().trim().min(1, 'validation.required').max(64, 'validation.maxLength'),
  reason: reasonSchema,
  csrfToken: csrfSchema,
});

export const cancelSubscriptionSchema = z.object({
  subscriptionId: z.string().min(1, 'validation.required'),
  reason: reasonSchema,
  csrfToken: csrfSchema,
});

export type ActivateSubscriptionInput = z.infer<typeof activateSubscriptionSchema>;
export type CancelSubscriptionInput = z.infer<typeof cancelSubscriptionSchema>;
