import { Skeleton } from '@scholarbot/ui'

/** Lesson browser skeleton: chips, then a list of rows. */
export default function LessonsLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton variant="rect" className="h-7 w-2/3" />
      <div className="flex flex-wrap gap-2">
        <Skeleton variant="rect" className="h-9 w-20 rounded-full" />
        <Skeleton variant="rect" className="h-9 w-24 rounded-full" />
        <Skeleton variant="rect" className="h-9 w-16 rounded-full" />
      </div>
      <Skeleton lines={5} />
    </div>
  )
}
