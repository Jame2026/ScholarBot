import Link from 'next/link';
import type { Metadata } from 'next';

import { EmptyState } from '@scholarbot/ui';

import { FilterBar } from '@/shared/components/filter-bar';
import { PageHeader } from '@/widgets/page-header/components/page-header';
import { LessonsTable } from '@/features/lessons-review/components/lessons-table';
import { LESSON_STATUS_OPTIONS } from '@/features/lessons-review/types';
import { listLessons } from '@/features/lessons-review/queries/lessons-queries';
import { lessonListQuerySchema, parseListQuery, toSortingState } from '@/shared/lib/filters';
import { getTranslator } from '@/i18n/request';

export const metadata: Metadata = { title: 'Lesson content' };

/** Lesson content list (draft → published review queue). */
export default async function ContentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = parseListQuery(lessonListQuerySchema, params);
  const t = await getTranslator();
  const { lessons, total, totalPages } = await listLessons(query);

  return (
    <div>
      <PageHeader title={t('content.title')} description={t('content.description')} />

      <FilterBar
        action="/lessons-review"
        q={query.q}
        searchLabel={t('common.search')}
        searchPlaceholder={t('content.searchPlaceholder')}
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'status',
            label: t('content.filterStatus'),
            value: query.status,
            allLabel: t('common.all'),
            options: LESSON_STATUS_OPTIONS.map((option) => ({
              value: option.value,
              label: t(option.labelKey),
            })),
          },
        ]}
        hidden={{ per_page: String(query.per_page) }}
      />

      <p className="mb-2 text-xs text-slate-500">
        {t('common.showingRange', {
          from: total === 0 ? 0 : (query.page - 1) * query.per_page + 1,
          to: Math.min(query.page * query.per_page, total),
          total,
        })}
      </p>

      {lessons.length === 0 ? (
        <EmptyState
          title={t('content.empty')}
          action={
            <Link href="/lessons-review" className="text-sm font-medium text-blue-700 hover:underline">
              {t('common.reset')}
            </Link>
          }
        />
      ) : (
        <LessonsTable
          lessons={lessons}
          pageIndex={Math.max(0, query.page - 1)}
          pageSize={query.per_page}
          pageCount={totalPages}
          sorting={toSortingState(query)}
          emptyMessage={t('content.empty')}
        />
      )}
    </div>
  );
}
