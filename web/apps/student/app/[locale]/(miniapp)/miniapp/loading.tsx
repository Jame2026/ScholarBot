import { Skeleton } from '@scholarbot/ui'

/** Mini App skeleton sized for the Telegram viewport. */
export default function MiniAppLoading() {
  return (
    <div className="space-y-4 px-4 py-4" aria-busy="true">
      <Skeleton variant="rect" className="h-6 w-2/3" />
      <Skeleton lines={2} />
      <Skeleton variant="rect" className="h-11 w-full" />
      <Skeleton variant="rect" className="h-11 w-full" />
    </div>
  )
}
