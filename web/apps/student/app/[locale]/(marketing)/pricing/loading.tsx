import { Skeleton } from '@scholarbot/ui'

/** Pricing skeleton: heading plus two plan cards. */
export default function PricingLoading() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-10" aria-busy="true">
      <Skeleton variant="rect" className="h-8 w-1/2" />
      <Skeleton lines={2} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton variant="rect" className="h-56 w-full" />
        <Skeleton variant="rect" className="h-56 w-full" />
      </div>
    </div>
  )
}
