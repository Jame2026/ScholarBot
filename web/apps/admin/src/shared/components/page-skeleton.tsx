import { Skeleton } from '@scholarbot/ui';

export interface PageSkeletonProps {
  /** Skeleton table rows; the table header is always drawn. */
  rows?: number;
  /** Column count for the skeleton table. */
  columns?: number;
  /** Render a detail layout (header + cards) instead of a table. */
  variant?: 'table' | 'detail';
}

/**
 * Shared `loading.tsx` body. Streaming skeletons keep the sidebar/top bar
 * stable while the server component awaits the API, so the layout does not jump
 * (FRONTEND_ARCHITECTURE §10/§11).
 */
export function PageSkeleton({ rows = 8, columns = 5, variant = 'table' }: PageSkeletonProps) {
  return (
    <div aria-busy="true" aria-live="polite" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton variant="rect" className="h-7 w-56" />
        <Skeleton variant="text" className="h-4 w-96 max-w-full" />
      </div>

      {variant === 'detail' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_unused, index) => (
            <div key={index} className="rounded-lg border border-border bg-surface-raised p-4">
              <Skeleton variant="text" className="h-4 w-32" />
              <div className="mt-3">
                <Skeleton lines={3} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-surface-raised">
          <div className="flex gap-4 border-b border-border bg-surface-muted p-3">
            {Array.from({ length: columns }, (_unused, index) => (
              <Skeleton key={index} variant="text" className="h-4 w-24" />
            ))}
          </div>
          <div className="flex flex-col divide-y divide-border">
            {Array.from({ length: rows }, (_unused, rowIndex) => (
              <div key={rowIndex} className="flex gap-4 p-3">
                {Array.from({ length: columns }, (_unused, columnIndex) => (
                  <Skeleton
                    key={columnIndex}
                    variant="text"
                    className={columnIndex === 0 ? 'h-4 w-40' : 'h-4 w-24'}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
