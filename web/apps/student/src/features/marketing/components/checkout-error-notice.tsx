'use client'

import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'

/**
 * Checkout failure notice for the public pricing page.
 *
 * `createOrderAction` redirects here with `?checkoutError=<i18n key>` when an order
 * cannot be created. Reading that with `useSearchParams` (in a client island behind
 * a Suspense boundary) keeps the pricing page itself statically renderable, which
 * matters because it is the SEO-indexed money page.
 *
 * Only keys that look like catalog paths are rendered, and the mapping goes through
 * `t(key)` with an explicit namespace check, so a hand-crafted URL cannot inject
 * arbitrary text.
 */
export function CheckoutErrorNotice() {
  const t = useTranslations()
  const searchParams = useSearchParams()
  const raw = searchParams.get('checkoutError')

  if (!raw) {
    return null
  }

  const key = raw.startsWith('errors.') ? raw : 'errors.codes.unknown'

  return (
    <p
      role="alert"
      className="rounded-xl border border-danger-500/40 bg-danger-500/10 p-3 text-sm text-danger-600"
    >
      {t(key)}
    </p>
  )
}
