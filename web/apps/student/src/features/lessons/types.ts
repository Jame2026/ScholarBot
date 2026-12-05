import type {
  Chapter,
  Grade,
  Lesson,
  LessonDetail,
  LessonSection,
  Subject,
} from '@scholarbot/api-client'

/**
 * The lessons feature owns the curriculum *data*: the wire types it reads and the
 * server-side query layer. Presentation concerns (section kinds, render order, reading
 * progress) belong to `widgets/lesson-reader`, so that importing them never drags the
 * feature's `server-only` query module into a client bundle.
 */

/** Everything the reader screen needs, assembled on the server. */
export interface LessonReaderData {
  readonly lesson: LessonDetail
  readonly chapter: Chapter | null
  readonly subject: Subject | null
  readonly grade: Grade | null
}

export type { Chapter, Grade, Lesson, LessonDetail, LessonSection, Subject }
