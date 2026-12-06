/** Cache tags for the public catalog; publishing content revalidates them. */
export const lessonTags = {
  all: 'lessons' as const,
  detail: (lessonId: string) => `lesson:${lessonId}` as const,
}
