import type { Metadata } from 'next';

import { Badge } from '@scholarbot/ui';

import {
  formatMicroUsd,
  LLM_REQUEST_STATUS_OPTIONS,
  listLlmRequests,
  LlmRequestsTable,
  summarizeRequests,
} from '@admin/features/llm-usage';
import { getAdminLocale, getTranslator } from '@admin/i18n/request';
import { FilterBar } from '@admin/shared/components/filter-bar';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { llmRequestListQuerySchema, parseListQuery, type RawSearchParams } from '@admin/shared/lib/filters';
import { PageHeader } from '@admin/widgets/page-header';
import { StatCard } from '@admin/widgets/stat-grid';

export const metadata: Metadata = { title: 'LLM requests' };

/** AI usage: totals and page metrics, then each model call. */
export default async function LlmRequestsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const query = parseListQuery(llmRequestListQuerySchema, await searchParams);
  const locale = await getAdminLocale();
  const t = await getTranslator();
  const { requests, total, totalPages } = await listLlmRequests(query);
  const summary = summarizeRequests(requests);
  const latestPrompt = requests[0]?.prompt_version;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('llm.requests.title')}
        description={t('llm.requests.description')}
        actions={
          latestPrompt ? (
            <Badge variant="info" className="px-3 py-1 font-mono text-xs">
              {latestPrompt}
            </Badge>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard locale={locale} label={t('ui.llm.requests')} value={total} />
        <StatCard locale={locale} label={t('ui.llm.cost')} value={formatMicroUsd(summary.costMicroUsd)} mono />
        <StatCard
          locale={locale}
          label={t('ui.llm.p95')}
          value={summary.p95LatencyMs === null ? null : `${summary.p95LatencyMs} ms`}
          mono
        />
        <StatCard
          locale={locale}
          label={t('ui.llm.failed')}
          value={summary.failed}
          tone={summary.failed > 0 ? 'danger' : 'default'}
        />
      </div>

      <FilterBar
        action={ADMIN_ROUTES.llmUsageRequests}
        searchable={false}
        searchLabel={t('common.search')}
        searchPlaceholder=""
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'status',
            label: t('common.status'),
            value: query.status,
            allLabel: t('common.all'),
            options: LLM_REQUEST_STATUS_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
          },
        ]}
        hidden={{ per_page: String(query.per_page) }}
      />

      <LlmRequestsTable
        requests={requests}
        pageIndex={Math.max(0, query.page - 1)}
        pageSize={query.per_page}
        pageCount={totalPages}
        emptyMessage={t('llm.requests.empty')}
      />
    </div>
  );
}
