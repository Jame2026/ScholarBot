'use server'

import { redirect } from 'next/navigation'

import { NO_STORE, getServerApiClient } from '@/lib/api-server'
import { isAuthenticated } from '@/lib/auth'
import { errorMessageKey } from '@/lib/errors'
import { resolveLocale } from '@/lib/locale'

import { createOrderSchema } from '../schemas/createOrderSchema'

/**
 * Retry path for an expired or failed order.
 *
 * A retry never reactivates the old order: a fresh order is created so the
 * gateway gets a new reference and the previous attempt stays auditable.
 */
export async function retryPaymentAction(formData: FormData): Promise<void> {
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

  try {
    const order = await api.orders.create({
      plan_id: parsed.data.plan_id,
      plan_price_id: parsed.data.plan_price_id,
      currency: parsed.data.currency,
    })

    redirect(`/${locale}/checkout/${order.public_id}`)
  } catch (error) {
    const key = errorMessageKey(error)
    redirect(`/${locale}/subscription?checkoutError=${encodeURIComponent(key)}`)
  }
}
