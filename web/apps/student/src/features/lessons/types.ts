import type { Chapter, Grade, Lesson, LessonDetail, LessonSection, Subject } from '@scholarbot/api-client'

/** A chapter with its published lessons, in curriculum order. */
export interface ChapterWithLessons {
  readonly chapter: Chapter
  readonly lessons: Lesson[]
}

/** A neighbouring lesson in the same curriculum, for previous/next links. */
export interface SiblingLesson {
  readonly chapterId: string
  readonly lesson: Lesson
}

/** Everything the reader route needs to render one lesson. */
export interface LessonReaderData {
  readonly lesson: LessonDetail
  readonly chapter: Chapter | null
  readonly subject: Subject | null
  readonly previous: SiblingLesson | null
  readonly next: SiblingLesson | null
}

export type { Chapter, Grade, Lesson, LessonDetail, LessonSection, Subject }
