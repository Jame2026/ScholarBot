import { Skeleton } from '@scholarbot/ui'

/** Checkout skeleton: summary, payment block, polling row. */
export default function CheckoutLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton variant="rect" className="h-7 w-1/2" />
      <Skeleton variant="rect" className="h-16 w-full" />
      <Skeleton variant="rect" className="h-24 w-full" />
      <Skeleton variant="rect" className="h-40 w-full" />
    </div>
  )
}
