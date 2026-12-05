/**
 * Lesson-reader presentation types.
 *
 * These live with the widget, not the feature: they describe how the reader screen
 * renders a lesson (section kinds, render order, the locally stored reading position)
 * rather than what the backend returns.
 */

import type { LessonSection } from '@scholarbot/api-client'

/** Section kinds the backend can send, in the order they must render. */
export const SECTION_KINDS = ['text', 'example', 'exercise', 'summary'] as const

export type SectionKind = (typeof SECTION_KINDS)[number]

/** i18n key (relative to the `lessons` namespace) for a section kind badge. */
export const SECTION_KIND_LABEL_KEYS: Readonly<Record<SectionKind, string>> = {
  text: 'sectionKind.text',
  example: 'sectionKind.example',
  exercise: 'sectionKind.exercise',
  summary: 'sectionKind.summary',
}

/** Reading progress persisted locally (localStorage is acceptable per §9.1). */
export interface ReadingProgress {
  readonly completed: boolean
  /** 0…1 fraction of the lesson the student has scrolled through. */
  readonly scrollPosition: number
}

/** Clamps a stored scroll fraction into the valid 0…1 range. */
export function clampProgress(value: number): number {
  if (Number.isNaN(value)) {
    return 0
  }
  return Math.min(1, Math.max(0, value))
}

/**
 * Sorts sections into render order.
 *
 * The API promises order and the UI enforces it here, in the widget: it is a render
 * concern, so it must not pull the feature's server-only query layer into a client or
 * test bundle.
 */
export function sortSections(sections: readonly LessonSection[]): LessonSection[] {
  return [...sections].sort((a, b) => a.sort_order - b.sort_order)
}

/** Progress as a whole percentage, for labels and meters. */
export function progressPercent(progress: ReadingProgress): number {
  return Math.round(clampProgress(progress.scrollPosition) * 100)
}
