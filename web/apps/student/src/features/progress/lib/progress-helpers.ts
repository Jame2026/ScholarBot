import type { ProgressSummary, Subject } from '@scholarbot/api-client'

/** Telegram's share sheet for a link plus a caption. */
export function telegramShareUrl(url: string, text: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
}

export type ProgressTone = 'none' | 'low' | 'good' | 'done'

/** Badge colour band for a completion percentage. */
export function progressTone(percent: number): ProgressTone {
  if (percent <= 0) return 'none'
  if (percent >= 100) return 'done'
  return percent < 50 ? 'low' : 'good'
}

export interface LessonRef {
  readonly subject_id: string
  readonly chapter_id: string
  readonly lesson_id: string
}

/** The reader route for a lesson. */
export function lessonPath(locale: string, ref: LessonRef): string {
  return `/${locale}/lessons/${ref.subject_id}/${ref.chapter_id}/${ref.lesson_id}`
}

/** Requested subject if it exists, else the one being read, else the first. */
export function defaultSubjectId(
  subjects: readonly Subject[],
  requested: string | undefined,
  progress: ProgressSummary | null,
): string | null {
  const has = (id: string | undefined) => id !== undefined && subjects.some((s) => s.id === id)
  if (has(requested)) return requested as string
  const reading = progress?.continue?.subject_id
  if (has(reading)) return reading as string
  return subjects[0]?.id ?? null
}
