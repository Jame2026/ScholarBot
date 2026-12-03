import { Skeleton } from '@scholarbot/ui'

/** Subscription skeleton: status card plus two plan cards. */
export default function SubscriptionLoading() {
  return (
    <div className="space-y-5" aria-busy="true">
      <Skeleton variant="rect" className="h-7 w-1/2" />
      <Skeleton variant="rect" className="h-28 w-full" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton variant="rect" className="h-52 w-full" />
        <Skeleton variant="rect" className="h-52 w-full" />
      </div>
    </div>
  )
}
