import { Skeleton } from '@scholarbot/ui'

export interface Props {
  /** Shape of the screen that is streaming in. */
  readonly variant?: 'article' | 'cards' | 'form' | 'list'
  /** Optional width cap for marketing pages. */
  readonly contained?: boolean
}

/**
 * Shared skeleton used by route-level `loading.tsx` files (§10).
 *
 * Every segment gets a loading state, and they should all read as "the same app is
 * arriving" rather than four different spinners, so the shapes are defined once and
 * the route file picks the closest one.
 */
export function RouteLoading({ variant = 'list', contained = false }: Props) {
  return (
    <div
      aria-busy="true"
      className={
        contained
          ? 'mx-auto w-full max-w-5xl space-y-4 px-4 py-10'
          : 'space-y-4 py-2'
      }
    >
      <Skeleton variant="rect" className="h-7 w-1/2" />

      {variant === 'article' ? (
        <>
          <Skeleton lines={2} />
          <Skeleton variant="rect" className="h-1.5 w-full rounded-full" />
          <Skeleton variant="rect" className="h-32 w-full" />
          <Skeleton variant="rect" className="h-28 w-full" />
        </>
      ) : null}

      {variant === 'cards' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton variant="rect" className="h-48 w-full" />
          <Skeleton variant="rect" className="h-48 w-full" />
        </div>
      ) : null}

      {variant === 'form' ? (
        <>
          <Skeleton lines={2} />
          <Skeleton variant="rect" className="h-24 w-full" />
          <Skeleton variant="rect" className="h-11 w-full" />
        </>
      ) : null}

      {variant === 'list' ? <Skeleton lines={5} /> : null}
    </div>
  )
}
