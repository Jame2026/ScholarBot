import { z } from 'zod'

/**
 * Shape stored in `localStorage` for reading progress.
 *
 * Progress is a UI convenience (FRONTEND_ARCHITECTURE.md §9.1), so the stored
 * value is validated on read: a hand-edited or legacy entry degrades to "not
 * started" instead of crashing the reader.
 */
export const readingProgressSchema = z.object({
  completed: z.boolean(),
  scrollPosition: z.number().min(0).max(1),
})

export type StoredReadingProgress = z.infer<typeof readingProgressSchema>

/** Parses an unknown JSON value; `null` when invalid. */
export function parseStoredProgress(value: unknown): StoredReadingProgress | null {
  const result = readingProgressSchema.safeParse(value)
  return result.success ? result.data : null
}
