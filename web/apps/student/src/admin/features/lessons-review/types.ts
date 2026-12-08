import type {
  AdminLesson,
  AdminLessonDetail,
  AdminLessonSection,
  AdminLessonSectionType,
} from '@scholarbot/api-client';

export type { AdminLesson, AdminLessonDetail, AdminLessonSection };

/** Filter chips on the review page; `all` sends no status filter. */
export const LESSON_FILTERS = [
  { value: 'draft', labelKey: 'ui.lessons.filterDraft' },
  { value: 'published', labelKey: 'ui.lessons.filterPublished' },
  { value: 'all', labelKey: 'ui.lessons.filterAll' },
] as const;

export type LessonFilter = (typeof LESSON_FILTERS)[number]['value'];

export function sectionKindLabelKey(kind: AdminLessonSectionType | string): string {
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

export function canPublish(lesson: Pick<AdminLesson, 'status'>): boolean {
  return lesson.status === 'draft';
}

export function canHold(lesson: Pick<AdminLesson, 'status'>): boolean {
  return lesson.status === 'published';
}

/** Sorts sections by their explicit `sort_order`, never by array position. */
export function orderSections(sections: readonly AdminLessonSection[]): AdminLessonSection[] {
  return sections.slice().sort((a, b) => a.sort_order - b.sort_order);
}
