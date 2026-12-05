import NextLink from 'next/link'

import { cn } from '@scholarbot/ui'

/**
 * Internal navigation primitive.
 *
 * Every student route lives under `/[locale]/...` and this app always builds hrefs
 * with an explicit locale (see `localePath`). That means a plain `next/link` is the
 * correct primitive: next-intl's `Link` would prepend a locale *again* (producing
 * `/km/km/lessons`) and requires an intl provider that the root `not-found` and the
 * error boundaries do not have.
 *
 * Locale-aware bits that genuinely need the router (the language switcher) use
 * `next/navigation` plus a computed path instead.
 */
export interface Props {
  readonly href: string
  readonly className?: string
  readonly children: React.ReactNode
  readonly prefetch?: boolean
  readonly 'aria-current'?: 'page' | undefined
  readonly 'aria-label'?: string
}

export function AppLink({
  href,
  className,
  children,
  prefetch,
  'aria-current': ariaCurrent,
  'aria-label': ariaLabel,
}: Props) {
  return (
    <NextLink
      href={href}
      prefetch={prefetch}
      aria-current={ariaCurrent}
      aria-label={ariaLabel}
      className={cn(className)}
    >
      {children}
    </NextLink>
  )
}
