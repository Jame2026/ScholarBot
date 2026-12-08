import Link from 'next/link';

import type { AdminLesson } from '@scholarbot/api-client';

import type { Translate } from '@admin/i18n/messages';
import { StatusBadge } from '@admin/shared/components/status-badge';

export interface LessonQueueProps {
  lessons: AdminLesson[];
  selectedId: string | null;
  hrefFor: (lessonId: string) => string;
  t: Translate;
}

/** Selectable lesson cards; the selection lives in the URL (`?lesson=`). */
export function LessonQueue({ lessons, selectedId, hrefFor, t }: LessonQueueProps) {
  if (lessons.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-foreground-muted">
        {t('ui.lessons.empty')}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {lessons.map((lesson) => {
        const selected = lesson.id === selectedId;
        return (
          <li key={lesson.id}>
            <Link
              href={hrefFor(lesson.id)}
              aria-current={selected ? 'true' : undefined}
              scroll={false}
              className={[
                'flex flex-col gap-2 rounded-xl border bg-surface-raised p-4 shadow-sm transition-colors',
                selected
                  ? 'border-2 border-brand-600'
                  : 'border-border hover:border-brand-300',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-foreground-muted">
                  {t('ui.dashboard.lessonMeta', { number: lesson.number, chapter: lesson.chapter_id })}
                </span>
                <StatusBadge area="ui" status={lesson.status} />
              </div>
              <span className="font-semibold text-foreground">{lesson.title_km}</span>
              {lesson.summary_km ? (
                <span className="line-clamp-2 text-sm text-foreground-muted">{lesson.summary_km}</span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
