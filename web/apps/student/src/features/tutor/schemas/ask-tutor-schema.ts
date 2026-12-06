import { z } from 'zod'

const numericId = z.string().regex(/^\d{1,18}$/)

/** A tutor question, optionally scoped to the student's grade and a subject. */
export const askTutorSchema = z.object({
  question: z.string().trim().min(2, 'question is too short').max(2000, 'question is too long'),
  subject_id: numericId.optional(),
  grade_id: numericId.optional(),
})

export type AskTutorInput = z.infer<typeof askTutorSchema>
