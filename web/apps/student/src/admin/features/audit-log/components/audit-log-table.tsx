'use client';

import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import { useTranslate } from '@admin/i18n/locale-provider';
import { DateTimeText } from '@admin/shared/components/date-time-text';
import { UrlDataTable } from '@admin/shared/components/url-data-table';
import { describeAuditChange } from '@admin/shared/lib/audit';
import { actionLabelKey, metadataRows, type AuditLogEntry } from '../types';

export interface AuditLogTableProps {
  entries: AuditLogEntry[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  sorting: { id: string; desc: boolean }[];
  emptyMessage: string;
}

/**
 * Append-only audit trail; read-only by design. Reason and before → after come
 * from the entry's metadata; any other metadata stays visible under the change.
 */
export function AuditLogTable({ entries, pageIndex, pageSize, pageCount, sorting, emptyMessage }: AuditLogTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<AuditLogEntry, unknown>[]>(
    () => [
      {
        id: 'created_at',
        header: t('ui.audit.time'),
        enableSorting: false,
        cell: ({ row }) => <DateTimeText value={row.original.created_at} className="text-sm" />,
      },
      {
        id: 'actor',
        header: t('ui.audit.actor'),
        enableSorting: false,
        cell: ({ row }) =>
          row.original.actor_public_id ? (
            <code className="admin-break-anywhere font-mono text-xs">{row.original.actor_public_id}</code>
          ) : (
            <span className="text-xs text-foreground-muted">{t('ui.audit.system')}</span>
          ),
      },
      {
        id: 'action',
        header: t('ui.audit.action'),
        enableSorting: false,
        cell: ({ row }) => {
          const labelKey = actionLabelKey(row.original.action);
          return (
            <div className="flex flex-col">
              <span className="font-mono text-xs font-bold text-brand-600">{row.original.action}</span>
              {labelKey ? <span className="text-xs text-foreground">{t(labelKey)}</span> : null}
              <span className="admin-break-anywhere font-mono text-xs text-foreground-muted">
                {row.original.subject_type} · {row.original.subject_id}
              </span>
            </div>
          );
        },
      },
      {
        id: 'reason',
        header: t('ui.audit.reason'),
        enableSorting: false,
        cell: ({ row }) => {
          const { reason } = describeAuditChange(row.original.metadata);
          return reason ? (
            <span className="text-sm">{reason}</span>
          ) : (
            <span className="text-xs text-foreground-muted">{t('ui.audit.noReason')}</span>
          );
        },
      },
      {
        id: 'change',
        header: t('ui.audit.change'),
        enableSorting: false,
        cell: ({ row }) => {
          const { before, after } = describeAuditChange(row.original.metadata);
          const rest = metadataRows(row.original.metadata).filter(
            (entry) => !['reason', 'before', 'after', 'from', 'to'].includes(entry.key),
          );
          return (
            <div className="flex max-w-md flex-col gap-1">
              {before !== null || after !== null ? (
                <span className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                  <span className="rounded bg-danger-container px-1.5 py-0.5 text-danger-600">{before ?? '∅'}</span>
                  <span aria-hidden="true">→</span>
                  <span className="rounded bg-success-container px-1.5 py-0.5 text-success-600">{after ?? '∅'}</span>
                </span>
              ) : null}
              {rest.map((entry) => (
                <span key={entry.key} className="admin-break-anywhere text-xs text-foreground-muted">
                  {entry.key}: <span className="text-foreground">{entry.value}</span>
                </span>
              ))}
            </div>
          );
        },
      },
    ],
    [t],
  );

  return (
    <UrlDataTable
      columns={columns}
      data={entries}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={sorting}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.id}
    />
  );
}
