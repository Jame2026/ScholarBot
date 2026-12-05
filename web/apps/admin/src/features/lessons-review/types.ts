import type { Lesson, LessonDetail, LessonSection } from '@scholarbot/api-client';

/** Feature-local types for lesson review. */
export type { Lesson, LessonDetail, LessonSection };

export const LESSON_STATUS_OPTIONS = [
  { value: 'draft', labelKey: 'content.status.draft' },
  { value: 'review', labelKey: 'content.status.review' },
  { value: 'published', labelKey: 'content.status.published' },
] as const;

/** Section kinds render with a label + distinct typography in the preview. */
export const LESSON_SECTION_KINDS = ['text', 'example', 'exercise', 'summary'] as const;

export function sectionKindLabelKey(kind: string): string {
  switch (kind) {
    case 'example':
      return 'content.sectionKinds.example';
    case 'exercise':
      return 'content.sectionKinds.exercise';
    case 'summary':
      return 'content.sectionKinds.summary';
    default:
      return 'content.sectionKinds.text';
  }
}

/** Only a published lesson is visible to students; it is "held" back to draft. */
export function canPublish(lesson: Pick<Lesson, 'status'>): boolean {
  return lesson.status !== 'published';
}

export function canHold(lesson: Pick<Lesson, 'status'>): boolean {
  return lesson.status === 'published';
}

/** Sorts sections by their explicit `sort_order`, never by array position. */
export function orderSections(sections: readonly LessonSection[]): LessonSection[] {
  return sections.slice().sort((a, b) => a.sort_order - b.sort_order);
}
