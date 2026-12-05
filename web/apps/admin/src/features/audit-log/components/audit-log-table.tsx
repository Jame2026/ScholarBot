'use client';

import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import { UrlDataTable } from '@/shared/components/url-data-table';
import { DateTimeText } from '@/shared/components/date-time-text';
import { useTranslate } from '@/i18n/locale-provider';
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
 * Append-only audit trail.
 *
 * Read-only by design: `audit_logs` is never updated or deleted by application
 * code, so the table offers no actions. The action column shows a translated label
 * for known actions and the raw stable id otherwise, plus the reason recorded in
 * its metadata — the reason is the whole point of auditing a sensitive action.
 */
export function AuditLogTable({
  entries,
  pageIndex,
  pageSize,
  pageCount,
  sorting,
  emptyMessage,
}: AuditLogTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<AuditLogEntry, unknown>[]>(() => {
    const knownAction = (action: string) => actionLabelKey(action);

    return [
      {
        id: 'created_at',
        accessorFn: (row) => row.created_at,
        header: t('auditLog.columns.createdAt'),
        enableSorting: false,
        cell: ({ row }) => <DateTimeText value={row.original.created_at} />,
      },
      {
        id: 'action',
        accessorFn: (row) => row.action,
        header: t('auditLog.columns.action'),
        enableSorting: false,
        cell: ({ row }) => {
          const labelKey = knownAction(row.original.action);
          return (
            <span className="flex flex-col">
              <span className="text-sm font-medium text-slate-900">
                {labelKey ? t(labelKey) : row.original.action}
              </span>
              <code className="text-xs text-slate-500">{row.original.action}</code>
            </span>
          );
        },
      },
      {
        id: 'subject',
        accessorFn: (row) => `${row.subject_type}:${row.subject_id}`,
        header: t('auditLog.columns.subject'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span className="text-xs text-slate-500">{row.original.subject_type}</span>
            <code className="admin-break-anywhere text-xs text-slate-700">
              {row.original.subject_id}
            </code>
          </span>
        ),
      },
      {
        id: 'actor',
        accessorFn: (row) => row.actor_public_id ?? '',
        header: t('auditLog.columns.actor'),
        enableSorting: false,
        cell: ({ row }) =>
          row.original.actor_public_id ? (
            <code className="admin-break-anywhere text-xs text-slate-700">
              {row.original.actor_public_id}
            </code>
          ) : (
            <span className="text-xs text-slate-400">{t('auditLog.systemActor')}</span>
          ),
      },
      {
        id: 'metadata',
        accessorFn: (row) => JSON.stringify(row.metadata),
        header: t('auditLog.columns.metadata'),
        enableSorting: false,
        cell: ({ row }) => {
          const rows = metadataRows(row.original.metadata);
          return rows.length === 0 ? (
            <span className="text-xs text-slate-400">{t('common.none')}</span>
          ) : (
            <dl className="flex max-w-md flex-col gap-0.5">
              {rows.map((entry) => (
                <div key={entry.key} className="flex gap-2 text-xs">
                  <dt className="shrink-0 font-medium text-slate-500">{entry.key}</dt>
                  <dd className="admin-break-anywhere min-w-0 text-slate-800">{entry.value}</dd>
                </div>
              ))}
            </dl>
          );
        },
      },
    ];
  }, [t]);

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
