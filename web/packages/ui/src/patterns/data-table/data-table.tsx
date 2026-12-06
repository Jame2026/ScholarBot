'use client'

import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import type * as React from 'react'
import { useState } from 'react'

import { cn } from '../../lib/cn'
import { IconButton } from '../../primitives/icon-button'
import { Skeleton } from '../../primitives/skeleton'

/** Props for {@link DataTable}. */
export interface DataTableProps<TData> {
  /** TanStack column definitions. */
  columns: ColumnDef<TData, unknown>[]
  /** Row data. */
  data: TData[]
  /** Rendered instead of rows when there is no data (and not loading). */
  emptyMessage?: React.ReactNode
  /** Accessible `<caption>`; visually hidden by default. */
  caption?: string
  /** Let the server paginate; disables client-side pagination. */
  manualPagination?: boolean
  /** Let the server sort; disables client-side sorting. */
  manualSorting?: boolean
  /** Total page count from the server (required with `manualPagination`). */
  pageCount?: number
  /** Controlled zero-based page index. */
  pageIndex?: number
  /** Controlled page size. */
  pageSize?: number
  /** Called when the page or page size changes. */
  onPageChange?: (pageIndex: number, pageSize: number) => void
  /** Called with the next sorting state. */
  onSortingChange?: (sorting: SortingState) => void
  /** Controlled sorting state. */
  sorting?: SortingState
  /** Show skeleton rows instead of data. */
  isLoading?: boolean
  /** Stable row id accessor; defaults to the row index. */
  getRowId?: (row: TData) => string
  className?: string
}

/**
 * Data table built on TanStack Table v8.
 *
 * Presentation only: it renders whatever `columns`/`data` it is given, and the
 * pagination/sorting callbacks let an admin page keep state on the server
 * (FRONTEND_ARCHITECTURE.md §9.4). Horizontal overflow is contained so wide
 * tables scroll inside their card instead of breaking the mobile layout.
 */
export function DataTable<TData>({
  columns,
  data,
  emptyMessage = 'គ្មានទិន្នន័យ',
  caption,
  manualPagination = false,
  manualSorting = false,
  pageCount,
  pageIndex,
  pageSize = 20,
  onPageChange,
  onSortingChange,
  sorting,
  isLoading = false,
  getRowId,
  className,
}: DataTableProps<TData>) {
  const [internalSorting, setInternalSorting] = useState<SortingState>([])

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting: sorting ?? internalSorting,
      ...(pageIndex === undefined ? {} : { pagination: { pageIndex, pageSize } }),
    },
    manualPagination,
    manualSorting,
    pageCount: manualPagination ? pageCount : undefined,
    getRowId: getRowId === undefined ? undefined : (row) => getRowId(row),
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting ?? internalSorting) : updater
      if (sorting === undefined) setInternalSorting(next)
      onSortingChange?.(next)
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: manualSorting ? undefined : getSortedRowModel(),
    getPaginationRowModel: manualPagination ? undefined : getPaginationRowModel(),
  })

  const rows = table.getRowModel().rows
  const showEmpty = !isLoading && rows.length === 0
  const currentPage = table.getState().pagination?.pageIndex ?? pageIndex ?? 0
  const totalPages = manualPagination ? (pageCount ?? 1) : Math.max(table.getPageCount(), 1)
  const canPrevious = manualPagination ? currentPage > 0 : table.getCanPreviousPage()
  const canNext = manualPagination ? currentPage + 1 < totalPages : table.getCanNextPage()

  /** Emit a page change for both controlled and self-managed modes. */
  const goToPage = (nextIndex: number) => {
    if (manualPagination) {
      onPageChange?.(nextIndex, pageSize)
      return
    }
    table.setPageIndex(nextIndex)
    onPageChange?.(nextIndex, pageSize)
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="overflow-x-auto rounded-lg border border-border bg-surface-raised">
        <table className="w-full border-collapse text-start text-sm">
          {caption === undefined ? null : <caption className="sr-only">{caption}</caption>}

          <thead className="bg-surface-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort()
                  const sorted = header.column.getIsSorted()

                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'
                      }
                      className="whitespace-nowrap border-b border-border px-3 py-2.5 text-start font-medium text-foreground-muted"
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 text-start hover:text-foreground"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <span aria-hidden="true" className="text-xs">
                            {sorted === 'asc' ? '▲' : sorted === 'desc' ? '▼' : '⇅'}
                          </span>
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>

          <tbody>
            {isLoading ? (
              Array.from({ length: 5 }, (_, rowIndex) => (
                <tr key={`skeleton-${rowIndex}`}>
                  {table.getVisibleLeafColumns().map((column) => (
                    <td key={column.id} className="border-b border-border px-3 py-3">
                      <Skeleton />
                    </td>
                  ))}
                </tr>
              ))
            ) : showEmpty ? (
              <tr>
                <td
                  colSpan={table.getVisibleLeafColumns().length}
                  className="px-3 py-8 text-center text-foreground-muted"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-surface-muted data-[selected]:bg-brand-50">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="border-b border-border px-3 py-3 text-foreground">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pager: shown only when there is more than one page to move between. */}
      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-foreground-muted">
            {currentPage + 1} / {totalPages}
          </p>
          <div className="flex items-center gap-1">
            <IconButton
              label="មុន"
              size="sm"
              variant="secondary"
              disabled={!canPrevious}
              onClick={() => goToPage(Math.max(currentPage - 1, 0))}
            >
              <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-2">
                <path d="m10 4-4 4 4 4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </IconButton>
            <IconButton
              label="បន្ទាប់"
              size="sm"
              variant="secondary"
              disabled={!canNext}
              onClick={() => goToPage(Math.min(currentPage + 1, totalPages - 1))}
            >
              <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-2">
                <path d="m6 4 4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </IconButton>
          </div>
        </div>
      ) : null}
    </div>
  )
}
