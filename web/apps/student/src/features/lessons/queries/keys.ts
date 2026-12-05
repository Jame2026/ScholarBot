/**
 * Lesson reader query keys.
 *
 * The first element mirrors the Next.js cache tag names so a client-side
 * invalidation and a server-side `revalidateTag('lessons')` stay aligned.
 */
export const lessonKeys = {
  all: ['lessons'] as const,
  grades: () => [...lessonKeys.all, 'grades'] as const,
  subjects: (gradeId: string) => [...lessonKeys.all, 'subjects', gradeId] as const,
  chapters: (subjectId: string) => [...lessonKeys.all, 'chapters', subjectId] as const,
  list: (chapterId: string) => [...lessonKeys.all, 'list', chapterId] as const,
  detail: (lessonId: string) => [...lessonKeys.all, `lesson:${lessonId}`] as const,
}

/** Cache tags used by the server data layer. */
export const lessonTags = {
  all: 'lessons' as const,
  detail: (lessonId: string) => `lesson:${lessonId}` as const,
}
