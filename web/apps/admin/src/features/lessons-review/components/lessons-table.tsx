'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import type { ColumnDef } from '@tanstack/react-table';

import { UrlDataTable } from '@/shared/components/url-data-table';
import { DateTimeText } from '@/shared/components/date-time-text';
import { StatusBadge } from '@/shared/components/status-badge';
import { useTranslate } from '@/i18n/locale-provider';
import type { Lesson } from '../types';

export interface LessonsTableProps {
  lessons: Lesson[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  sorting: { id: string; desc: boolean }[];
  emptyMessage: string;
}

/** Lessons list. Grades/subjects arrive as ids, so the table shows ids where names are unavailable. */
export function LessonsTable({
  lessons,
  pageIndex,
  pageSize,
  pageCount,
  sorting,
  emptyMessage,
}: LessonsTableProps) {
  const t = useTranslate();

  const columns = useMemo<ColumnDef<Lesson, unknown>[]>(
    () => [
      {
        id: 'title_km',
        accessorFn: (row) => row.title_km,
        header: t('content.columns.title'),
        enableSorting: true,
        cell: ({ row }) => (
          <Link
            href={`/lessons-review/${encodeURIComponent(row.original.public_id)}`}
            className="font-medium text-blue-700 hover:underline"
          >
            {row.original.title_km || t('content.detail.noTitle')}
          </Link>
        ),
      },
      {
        id: 'title_en',
        accessorFn: (row) => row.title_en,
        header: t('content.detail.englishTitle'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-slate-600">
            {row.original.title_en || t('content.detail.noTitle')}
          </span>
        ),
      },
      {
        id: 'grade_id',
        accessorFn: (row) => row.grade_id,
        header: t('content.columns.grade'),
        enableSorting: false,
        cell: ({ getValue }) => <code className="text-xs">{String(getValue())}</code>,
      },
      {
        id: 'subject_id',
        accessorFn: (row) => row.subject_id,
        header: t('content.columns.subject'),
        enableSorting: false,
        cell: ({ getValue }) => <code className="text-xs">{String(getValue())}</code>,
      },
      {
        id: 'estimated_minutes',
        accessorFn: (row) => row.estimated_minutes,
        header: t('content.columns.minutes'),
        enableSorting: false,
      },
      {
        id: 'status',
        accessorFn: (row) => row.status,
        header: t('content.columns.status'),
        enableSorting: false,
        cell: ({ row }) => <StatusBadge area="content" status={row.original.status} />,
      },
      {
        id: 'published_at',
        accessorFn: (row) => row.published_at ?? '',
        header: t('content.columns.publishedAt'),
        enableSorting: true,
        cell: ({ row }) => (
          <DateTimeText value={row.original.published_at} fallback={t('common.none')} />
        ),
      },
    ],
    [t],
  );

  return (
    <UrlDataTable
      columns={columns}
      data={lessons}
      pageIndex={pageIndex}
      pageSize={pageSize}
      pageCount={pageCount}
      sorting={sorting}
      emptyMessage={emptyMessage}
      getRowId={(row) => row.public_id}
    />
  );
}
