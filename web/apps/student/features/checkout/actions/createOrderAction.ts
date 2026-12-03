'use server'

import { redirect } from 'next/navigation'

import { NO_STORE, getServerApiClient } from '@/lib/api-server'
import { isAuthenticated } from '@/lib/auth'
import { errorMessageKey } from '@/lib/errors'
import { resolveLocale } from '@/lib/locale'

import { createOrderSchema } from '../schemas/createOrderSchema'

/**
 * Creates an order from the submitted plan and sends the student to checkout.
 *
 * The Server Action re-checks the session (proxy redirects are UX only) and
 * validates every field. Amounts are never computed here: the backend owns
 * pricing, and the order payload is the single source for what will be charged.
 * The `Idempotency-Key` is sent by `@scholarbot/api-client` for `orders.create`.
 */
export async function createOrderAction(formData: FormData): Promise<void> {
  const parsed = createOrderSchema.safeParse({
    plan_id: formData.get('plan_id'),
    plan_price_id: formData.get('plan_price_id') ?? undefined,
    currency: formData.get('currency') ?? undefined,
    locale: formData.get('locale') ?? undefined,
  })

  if (!parsed.success) {
    redirect('/')
  }

  const locale = resolveLocale(parsed.data.locale)

  if (!(await isAuthenticated())) {
    redirect(`/${locale}?authRequired=1`)
  }

  const api = getServerApiClient(NO_STORE)

  let orderId: string

  try {
    const order = await api.orders.create({
      plan_id: parsed.data.plan_id,
      plan_price_id: parsed.data.plan_price_id,
      currency: parsed.data.currency,
    })
    orderId = order.public_id
  } catch (error) {
    // The checkout screen renders the localized key from the query string.
    const key = errorMessageKey(error)
    redirect(`/${locale}/subscription?checkoutError=${encodeURIComponent(key)}`)
  }

  redirect(`/${locale}/checkout/${orderId}`)
}
