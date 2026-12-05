import { Skeleton } from '@scholarbot/ui'

/**
 * Fallback for the curriculum navigator.
 *
 * The catalog read depends on `searchParams`, so it streams: the page header is
 * part of the static shell and the tree arrives behind this skeleton.
 */
export function LessonNavSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="flex flex-wrap gap-2">
        <Skeleton variant="rect" className="h-9 w-20 rounded-full" />
        <Skeleton variant="rect" className="h-9 w-24 rounded-full" />
        <Skeleton variant="rect" className="h-9 w-16 rounded-full" />
        <Skeleton variant="rect" className="h-9 w-24 rounded-full" />
      </div>
      <Skeleton lines={4} />
    </div>
  )
}
