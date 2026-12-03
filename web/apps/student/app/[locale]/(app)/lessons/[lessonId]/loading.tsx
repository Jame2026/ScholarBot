import { Skeleton } from '@scholarbot/ui'

/** Lesson reader skeleton that mirrors the article rhythm. */
export default function LessonLoading() {
  return (
    <div className="space-y-5" aria-busy="true">
      <Skeleton variant="text" className="h-4 w-1/3" />
      <Skeleton variant="rect" className="h-8 w-3/4" />
      <Skeleton variant="rect" className="h-1.5 w-full rounded-full" />
      <div className="space-y-4">
        <Skeleton variant="rect" className="h-32 w-full" />
        <Skeleton variant="rect" className="h-28 w-full" />
        <Skeleton variant="rect" className="h-28 w-full" />
      </div>
    </div>
  )
}
