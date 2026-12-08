import { z } from 'zod';

/**
 * Publishing puts Khmer lesson content in front of students, and pulling it back
 * hides it again: both need a reason, which the backend writes to `audit_logs`.
 */

export const LESSON_REASON_MIN_LENGTH = 5;
export const LESSON_REASON_MAX_LENGTH = 500;

export const reviewLessonSchema = z.object({
  lessonId: z.string().min(1, 'validation.required'),
  publish: z.boolean(),
  reason: z
    .string()
    .trim()
    .min(LESSON_REASON_MIN_LENGTH, 'validation.minLength')
    .max(LESSON_REASON_MAX_LENGTH, 'validation.maxLength'),
  csrfToken: z.string().min(1, 'validation.required'),
});

export type ReviewLessonInput = z.infer<typeof reviewLessonSchema>;
