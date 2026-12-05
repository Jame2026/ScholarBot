import type { Metadata } from 'next';

import { EmptyState } from '@scholarbot/ui';

import { FilterBar } from '@/shared/components/filter-bar';
import { PageHeader } from '@/widgets/page-header';
import { AuditLogTable } from '@/features/audit-log/components/audit-log-table';
import { listAuditLogs } from '@/features/audit-log/queries/audit-log-queries';
import { auditLogListQuerySchema } from '@/features/audit-log/schemas/audit-log-schemas';
import { AUDIT_ACTION_OPTIONS, AUDIT_SUBJECT_TYPE_OPTIONS } from '@/features/audit-log/types';
import { getTranslator } from '@/i18n/request';
import { parseListQuery, toSortingState } from '@/shared/lib/filters';

export const metadata: Metadata = { title: 'Audit log' };

/**
 * Append-only audit trail (read-only).
 *
 * FRONTEND_ARCHITECTURE §9.4: sensitive actions require a reason and the backend
 * writes `audit_logs`. This page is where support proves what happened and why —
 * so the reason (in `metadata`) is rendered inline rather than hidden in a detail
 * page, and there are no actions: the table is immutable by design.
 */
export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = parseListQuery(auditLogListQuerySchema, params);
  const t = await getTranslator();
  const { entries, total, totalPages } = await listAuditLogs(query);

  return (
    <div>
      <PageHeader title={t('auditLog.title')} description={t('auditLog.description')} />

      <FilterBar
        action="/audit-log"
        q={undefined}
        searchLabel={t('auditLog.filterAction')}
        searchPlaceholder={t('common.searchPlaceholder')}
        resetLabel={t('common.reset')}
        selects={[
          {
            name: 'action',
            label: t('auditLog.filterAction'),
            value: query.action,
            allLabel: t('common.all'),
            options: AUDIT_ACTION_OPTIONS.map((option) => ({
              value: option.value,
              label: t(option.labelKey),
            })),
          },
          {
            name: 'subject_type',
            label: t('auditLog.filterSubjectType'),
            value: query.subject_type,
            allLabel: t('common.all'),
            options: AUDIT_SUBJECT_TYPE_OPTIONS.map((option) => ({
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

      {entries.length === 0 ? (
        <EmptyState title={t('auditLog.empty')} />
      ) : (
        <AuditLogTable
          entries={entries}
          pageIndex={Math.max(0, query.page - 1)}
          pageSize={query.per_page}
          pageCount={totalPages}
          sorting={toSortingState(query)}
          emptyMessage={t('auditLog.empty')}
        />
      )}
    </div>
  );
}
