import { z } from 'zod'

/** Feedback payload accepted by `sendFeedbackAction`. */
export const feedbackSchema = z.object({
  message_id: z.string().min(1).max(128),
  rating: z.union([z.literal(1), z.literal(-1)]),
  comment: z.string().max(1000).optional(),
})

export type FeedbackInput = z.infer<typeof feedbackSchema>
