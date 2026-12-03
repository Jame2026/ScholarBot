import Link from 'next/link';
import type { Metadata } from 'next';

import { EmptyState } from '@scholarbot/ui';

import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { LlmRequestsTable } from '@/features/llm-usage/components/LlmRequestsTable';
import { LLM_REQUEST_STATUS_OPTIONS } from '@/features/llm-usage/types';
import { listLlmRequests } from '@/features/llm-usage/queries/llmQueries';
import { llmRequestListQuerySchema, parseListQuery, toSortingState } from '@/lib/filters';
import { getTranslator } from '@/lib/i18n';

export const metadata: Metadata = { title: 'LLM requests' };

/** LLM request log: provider model, tokens, cost (USD), latency and status. */
export default async function LlmRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = parseListQuery(llmRequestListQuerySchema, params);
  const t = await getTranslator();
  const { requests, total, totalPages } = await listLlmRequests(query);

  return (
    <div>
      <PageHeader title={t('llm.requests.title')} description={t('llm.requests.description')} />

      <FilterBar
        action="/llm/requests"
        q={query.q}
        searchLabel={t('common.search')}
        searchPlaceholder={t('common.searchPlaceholder')}
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'status',
            label: t('llm.requests.filterStatus'),
            value: query.status,
            allLabel: t('common.all'),
            options: LLM_REQUEST_STATUS_OPTIONS.map((option) => ({
              value: option.value,
              label: t(option.labelKey),
            })),
          },
        ]}
        hidden={{ per_page: String(query.per_page) }}
      />

      <p className="mb-2 text-xs text-slate-500">
        {t('llm.requests.costHint')} ·{' '}
        {t('common.showingRange', {
          from: total === 0 ? 0 : (query.page - 1) * query.per_page + 1,
          to: Math.min(query.page * query.per_page, total),
          total,
        })}
      </p>

      {requests.length === 0 ? (
        <EmptyState
          title={t('llm.requests.empty')}
          action={
            <Link href="/llm/requests" className="text-sm font-medium text-blue-700 hover:underline">
              {t('common.reset')}
            </Link>
          }
        />
      ) : (
        <LlmRequestsTable
          requests={requests}
          pageIndex={Math.max(0, query.page - 1)}
          pageSize={query.per_page}
          pageCount={totalPages}
          sorting={toSortingState(query)}
          emptyMessage={t('llm.requests.empty')}
        />
      )}
    </div>
  );
}
