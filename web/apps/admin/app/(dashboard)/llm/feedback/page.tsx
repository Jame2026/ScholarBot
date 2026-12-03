import Link from 'next/link';
import type { Metadata } from 'next';

import { EmptyState } from '@scholarbot/ui';

import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { FeedbackTable } from '@/features/llm-usage/components/FeedbackTable';
import { FEEDBACK_RATING_OPTIONS } from '@/features/llm-usage/types';
import { listFeedback } from '@/features/llm-usage/queries/llmQueries';
import { feedbackListQuerySchema, parseListQuery, toSortingState } from '@/lib/filters';
import { getTranslator } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Feedback' };

/** Feedback list: rating plus comment, filterable by rating. */
export default async function FeedbackPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = parseListQuery(feedbackListQuerySchema, params);
  const t = await getTranslator();
  const { feedback, total, totalPages } = await listFeedback(query);

  return (
    <div>
      <PageHeader title={t('llm.feedback.title')} description={t('llm.feedback.description')} />

      <FilterBar
        action="/llm/feedback"
        q={query.q}
        searchLabel={t('common.search')}
        searchPlaceholder={t('common.searchPlaceholder')}
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'rating',
            label: t('llm.feedback.filterRating'),
            value: query.rating,
            allLabel: t('common.all'),
            options: FEEDBACK_RATING_OPTIONS.map((option) => ({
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

      {feedback.length === 0 ? (
        <EmptyState
          title={t('llm.feedback.empty')}
          action={
            <Link href="/llm/feedback" className="text-sm font-medium text-blue-700 hover:underline">
              {t('common.reset')}
            </Link>
          }
        />
      ) : (
        <FeedbackTable
          feedback={feedback}
          pageIndex={Math.max(0, query.page - 1)}
          pageSize={query.per_page}
          pageCount={totalPages}
          sorting={toSortingState(query)}
          emptyMessage={t('llm.feedback.empty')}
        />
      )}
    </div>
  );
}
