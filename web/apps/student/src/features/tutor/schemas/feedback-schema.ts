import { z } from 'zod'

/** Thumbs up/down on one tutor answer. */
export const feedbackSchema = z.object({
  message_id: z.string().regex(/^\d{1,18}$/),
  rating: z.enum(['up', 'down']),
  comment: z.string().max(1000).optional(),
})

export type FeedbackInput = z.infer<typeof feedbackSchema>
