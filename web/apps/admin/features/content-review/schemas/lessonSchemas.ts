import { z } from 'zod';

/**
 * Zod schemas for lesson review.
 *
 * Publishing puts Khmer lesson content in front of students, so it is a sensitive
 * action: it requires a reason (written to `audit_logs`) even though the backend
 * field is optional — the dashboard simply never sends one without a reason.
 */

export const LESSON_REASON_MIN_LENGTH = 5;
export const LESSON_REASON_MAX_LENGTH = 500;

const reasonSchema = z
  .string()
  .trim()
  .min(LESSON_REASON_MIN_LENGTH, 'validation.minLength')
  .max(LESSON_REASON_MAX_LENGTH, 'validation.maxLength');

export const publishLessonSchema = z.object({
  lessonId: z.string().min(1, 'validation.required'),
  reason: reasonSchema,
  csrfToken: z.string().min(1, 'validation.required'),
});

export const holdLessonSchema = z.object({
  lessonId: z.string().min(1, 'validation.required'),
  reason: reasonSchema,
  csrfToken: z.string().min(1, 'validation.required'),
});

export type PublishLessonInput = z.infer<typeof publishLessonSchema>;
export type HoldLessonInput = z.infer<typeof holdLessonSchema>;
