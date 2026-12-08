import type { Metadata } from 'next';

import { FEEDBACK_RATING_OPTIONS, FeedbackTable, listFeedback } from '@admin/features/feedback';
import { getAdminLocale, getTranslator } from '@admin/i18n/request';
import { FilterBar } from '@admin/shared/components/filter-bar';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { feedbackListQuerySchema, parseListQuery, type RawSearchParams } from '@admin/shared/lib/filters';
import { PageHeader } from '@admin/widgets/page-header';
import { StatCard } from '@admin/widgets/stat-grid';

export const metadata: Metadata = { title: 'Feedback' };

/** Student ratings of tutor answers, with the rated answer inline. */
export default async function FeedbackPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const query = parseListQuery(feedbackListQuerySchema, await searchParams);
  const locale = await getAdminLocale();
  const t = await getTranslator();
  const { feedback, total, totalPages } = await listFeedback(query);
  const helpful = feedback.filter((row) => row.rating === 'up').length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('llm.feedback.title')} description={t('llm.feedback.description')} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard locale={locale} label={t('ui.llm.feedbackTotal')} value={total} />
        <StatCard
          locale={locale}
          label={t('ui.llm.helpful')}
          value={feedback.length === 0 ? null : `${helpful} / ${feedback.length}`}
          tone="success"
          mono
        />
      </div>

      <FilterBar
        action={ADMIN_ROUTES.llmUsageFeedback}
        searchable={false}
        searchLabel={t('common.search')}
        searchPlaceholder=""
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'rating',
            label: t('ui.llm.rating'),
            value: query.rating,
            allLabel: t('common.all'),
            options: FEEDBACK_RATING_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
          },
        ]}
        hidden={{ per_page: String(query.per_page) }}
      />

      <FeedbackTable
        feedback={feedback}
        pageIndex={Math.max(0, query.page - 1)}
        pageSize={query.per_page}
        pageCount={totalPages}
        emptyMessage={t('llm.feedback.empty')}
      />
    </div>
  );
}
