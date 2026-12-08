'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import type { ColumnDef, SortingState } from '@tanstack/react-table';

import { DataTable } from '@scholarbot/ui';

import { buildListSearchParams } from '@admin/shared/lib/filters';

export interface UrlDataTableProps<TData> {
  // `any` is TanStack's own second generic parameter (the column *value* type);
  // narrowing it makes every `ColumnDef<TData, TValue>` array non-assignable.
  columns: ColumnDef<TData, any>[];
  data: TData[];
  /** 0-based page index (TanStack convention); pages pass `page - 1`. */
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  /** Current server-side sorting, one column only (the API takes one field). */
  sorting: SortingState;
  emptyMessage: React.ReactNode;
  getRowId?: (row: TData) => string;
  isLoading?: boolean;
  /** Set for a second table on a detail page (avoids clobbering `page`). */
  pageParam?: string;
}

/**
 * Pagination and sorting live in `searchParams`, so the Server Component owns
 * the data and the table only *requests* a new slice. That keeps the initial
 * paint server-rendered (no client fetch, no loading flash) while still giving
 * staff an interactive table.
 */
function UrlDataTableInner<TData>({
  columns,
  data,
  pageIndex,
  pageSize,
  pageCount,
  sorting,
  emptyMessage,
  getRowId,
  isLoading,
  pageParam = 'page',
}: UrlDataTableProps<TData>) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const currentQuery = useMemo(() => {
    const query: Record<string, string | undefined> = {};
    searchParams.forEach((value, key) => {
      query[key] = value;
    });
    return query;
  }, [searchParams]);

  const pushQuery = useCallback(
    (updates: Record<string, string | number | undefined>) => {
      const queryString = buildListSearchParams(
        { ...currentQuery, ...updates },
        undefined,
      );
      router.push(`${pathname}${queryString}`, { scroll: false });
    },
    [currentQuery, pathname, router],
  );

  const handlePageChange = useCallback(
    (nextPageIndex: number, nextPageSize: number) => {
      pushQuery({
        [pageParam]: nextPageIndex + 1,
        per_page: nextPageSize,
      });
    },
    [pageParam, pushQuery],
  );

  const handleSortingChange = useCallback(
    (nextSorting: SortingState) => {
      const [first] = nextSorting;
      if (!first) {
        pushQuery({ sort: undefined, direction: undefined, [pageParam]: 1 });
        return;
      }
      pushQuery({
        sort: first.id,
        direction: first.desc ? 'desc' : 'asc',
        [pageParam]: 1,
      });
    },
    [pageParam, pushQuery],
  );

  return (
    <DataTable
      columns={columns}
      data={data}
      manualPagination
      manualSorting
      pageCount={pageCount}
      pageIndex={pageIndex}
      pageSize={pageSize}
      onPageChange={handlePageChange}
      sorting={sorting}
      onSortingChange={handleSortingChange}
      emptyMessage={emptyMessage}
      isLoading={isLoading}
      getRowId={getRowId}
    />
  );
}

/**
 * Generic wrapper over `@scholarbot/ui`'s presentational `DataTable`, wiring
 * manual pagination/sorting to the URL. Each feature only supplies its columns.
 */
export function UrlDataTable<TData>(props: UrlDataTableProps<TData>) {
  return <UrlDataTableInner {...props} />;
}
