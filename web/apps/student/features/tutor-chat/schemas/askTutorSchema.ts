import { z } from 'zod'

/**
 * Tutor question validation, shared by the composer and the SSE Route Handler.
 *
 * Khmer text is validated by grapheme-ish length, not by words: Khmer does not
 * separate words with spaces (CONVENTIONS.md §10), so a word count would be
 * meaningless. The limit protects the backend prompt budget.
 */
export const askTutorSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'question is too short')
    .max(2000, 'question is too long'),
  lesson_id: z.string().min(1).max(64).optional(),
  subject_id: z.string().min(1).max(64).optional(),
  grade_id: z.string().min(1).max(64).optional(),
})

export type AskTutorInput = z.infer<typeof askTutorSchema>
