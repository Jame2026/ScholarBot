import { Skeleton } from '@scholarbot/ui'

/** Tutor screen skeleton: quota banner, empty conversation, composer. */
export default function TutorLoading() {
  return (
    <div className="flex flex-1 flex-col gap-4" aria-busy="true">
      <Skeleton variant="rect" className="h-7 w-1/2" />
      <Skeleton variant="rect" className="h-9 w-full" />
      <Skeleton lines={4} />
      <Skeleton variant="rect" className="mt-auto h-24 w-full" />
    </div>
  )
}
