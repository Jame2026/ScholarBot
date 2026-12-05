import { z } from 'zod';

/**
 * Zod schemas for channel-post dispatch.
 *
 * Dispatching sends a Khmer message to every subscriber of a Telegram channel —
 * irreversible and externally visible — so it requires an admin, a reason (written
 * to `audit_logs`) and a valid post id.
 */

export const CHANNEL_POST_REASON_MIN_LENGTH = 5;
export const CHANNEL_POST_REASON_MAX_LENGTH = 500;

export const dispatchChannelPostSchema = z.object({
  postId: z.string().min(1, 'validation.required'),
  reason: z
    .string()
    .trim()
    .min(CHANNEL_POST_REASON_MIN_LENGTH, 'validation.minLength')
    .max(CHANNEL_POST_REASON_MAX_LENGTH, 'validation.maxLength'),
  csrfToken: z.string().min(1, 'validation.required'),
});

export type DispatchChannelPostInput = z.infer<typeof dispatchChannelPostSchema>;

/** Body rules for a new post (used by the compose form, if added later). */
export const createChannelPostSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'validation.required')
    // Telegram's hard limit is 4096 characters for a message.
    .max(4096, 'validation.maxLength'),
  scheduledAt: z
    .string()
    .trim()
    .optional()
    .refine((value) => value === undefined || !Number.isNaN(Date.parse(value)), {
      message: 'validation.required',
    }),
});

export type CreateChannelPostInput = z.infer<typeof createChannelPostSchema>;
