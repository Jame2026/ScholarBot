import { Skeleton } from '@scholarbot/ui'

/** Profile skeleton: identity, usage, subscription. */
export default function ProfileLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton variant="rect" className="h-7 w-1/3" />
      <Skeleton variant="rect" className="h-32 w-full" />
      <Skeleton variant="rect" className="h-28 w-full" />
      <Skeleton variant="rect" className="h-20 w-full" />
    </div>
  )
}
