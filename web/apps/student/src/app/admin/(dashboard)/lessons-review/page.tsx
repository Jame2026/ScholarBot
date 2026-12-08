import Link from 'next/link';
import type { Metadata } from 'next';

import { Badge } from '@scholarbot/ui';

import {
  canHold,
  canPublish,
  getLesson,
  HoldLessonDialog,
  LESSON_FILTERS,
  LessonQueue,
  LessonSectionsPreview,
  listLessons,
  PublishLessonDialog,
  type LessonFilter,
} from '@admin/features/lessons-review';
import { getTranslator } from '@admin/i18n/request';
import { requireStaff } from '@admin/server/session';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { flattenSearchParams, type RawSearchParams } from '@admin/shared/lib/filters';
import { can } from '@admin/shared/lib/permissions';
import { PageHeader } from '@admin/widgets/page-header';

export const metadata: Metadata = { title: 'Lesson review' };

const QUEUE_SIZE = 50;

function parseFilter(value: string | undefined): LessonFilter {
  return value === 'published' || value === 'all' ? value : 'draft';
}

/** Split review view: the queue on the left, the selected lesson on the right. */
export default async function LessonReviewPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const params = flattenSearchParams(await searchParams);
  const filter = parseFilter(params.status);
  const session = await requireStaff();
  const t = await getTranslator();

  const [queue, drafts] = await Promise.all([
    listLessons({
      page: 1,
      per_page: QUEUE_SIZE,
      status: filter === 'all' ? undefined : filter,
    }),
    filter === 'draft'
      ? null
      : listLessons({ page: 1, per_page: 1, status: 'draft' }),
  ]);
  const draftTotal = drafts ? drafts.total : queue.total;

  const selectedId = params.lesson ?? queue.lessons[0]?.id ?? null;
  const selected = selectedId ? await getLesson(selectedId) : null;
  const canManage = can(session.role, 'manage_content');

  const hrefFor = (next: { status?: LessonFilter; lesson?: string }) => {
    const search = new URLSearchParams();
    search.set('status', next.status ?? filter);
    if (next.lesson) search.set('lesson', next.lesson);
    return `${ADMIN_ROUTES.lessonsReview}?${search.toString()}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('nav.content')}
        description={t('content.description')}
        actions={
          <Badge variant={draftTotal > 0 ? 'warning' : 'neutral'} className="px-3 py-1 text-sm">
            {t('ui.lessons.draftsPending', { count: draftTotal })}
          </Badge>
        }
      />

      <nav aria-label={t('content.filterStatus')} className="flex flex-wrap gap-2">
        {LESSON_FILTERS.map((option) => {
          const active = option.value === filter;
          return (
            <Link
              key={option.value}
              href={hrefFor({ status: option.value })}
              aria-current={active ? 'page' : undefined}
              className={[
                'rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors',
                active
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-border bg-surface-raised text-foreground-muted hover:border-brand-300',
              ].join(' ')}
            >
              {t(option.labelKey)}
            </Link>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <LessonQueue
            lessons={queue.lessons}
            selectedId={selected?.id ?? null}
            hrefFor={(lessonId) => hrefFor({ lesson: lessonId })}
            t={t}
          />
        </div>

        <section
          aria-live="polite"
          className="flex min-w-0 flex-col gap-5 rounded-xl border border-border bg-surface-muted p-5 lg:col-span-7"
        >
          {selected ? (
            <>
              <header className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="font-mono text-xs text-foreground-muted">
                    #{selected.id} ·{' '}
                    {t('ui.dashboard.lessonMeta', {
                      number: selected.number,
                      chapter: selected.chapter_id,
                    })}{' '}
                    · {t('ui.lessons.sections', { count: selected.sections.length })}
                  </span>
                  <h2 className="font-display text-2xl font-bold text-foreground">
                    {selected.title_km}
                  </h2>
                  <div>
                    <StatusBadge area="ui" status={selected.status} />
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    href={ADMIN_ROUTES.lessonReview(selected.id)}
                    className="text-sm font-semibold text-brand-600 hover:underline"
                  >
                    {t('ui.lessons.openFull')}
                  </Link>
                  {canManage && canHold(selected) ? <HoldLessonDialog lessonId={selected.id} /> : null}
                  {canManage && canPublish(selected) ? (
                    <PublishLessonDialog lessonId={selected.id} />
                  ) : null}
                </div>
              </header>
              {selected.summary_km ? (
                <p className="text-sm text-foreground-muted">{selected.summary_km}</p>
              ) : null}
              {!canManage ? (
                <p className="text-xs text-foreground-muted">{t('content.detail.readOnlyNote')}</p>
              ) : null}
              <LessonSectionsPreview sections={selected.sections} t={t} />
            </>
          ) : (
            <p className="py-10 text-center text-sm text-foreground-muted">{t('ui.lessons.selectHint')}</p>
          )}
        </section>
      </div>
    </div>
  );
}
