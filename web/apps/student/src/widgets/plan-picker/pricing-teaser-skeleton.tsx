import { Skeleton } from '@scholarbot/ui'

/**
 * Fallback shown while the pricing block streams.
 *
 * Plans come from the API during revalidation; showing the skeleton keeps the
 * marketing page's shell instant even when the API is slow (FRONTEND_ARCHITECTURE
 * §10: Suspense around slow data).
 */
export function PricingTeaserSkeleton() {
  return (
    <section className="mx-auto w-full max-w-5xl px-4 pb-14" aria-busy="true">
      <Skeleton variant="rect" className="h-6 w-1/3" />
      <Skeleton lines={2} className="mt-2" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Skeleton variant="rect" className="h-56 w-full" />
        <Skeleton variant="rect" className="h-56 w-full" />
      </div>
    </section>
  )
}
