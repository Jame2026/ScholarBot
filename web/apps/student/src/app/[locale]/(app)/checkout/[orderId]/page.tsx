import { notFound } from 'next/navigation'

import { CheckoutPanel, getOrder, toOrderSnapshot } from '@/features/checkout'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'

interface CheckoutPageProps {
  readonly params: Promise<{ locale: string; orderId: string }>
}

/**
 * Checkout screen.
 *
 * The order is read with `no-store` on the server, then handed to the client poller.
 * Payment success is decided only by later `GET /orders/{id}` responses — never by this
 * page's URL, a return URL or an `order` query flag (§9.3).
 */
export default async function CheckoutPage({ params }: CheckoutPageProps) {
  const { locale: raw, orderId } = await params

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
  const order = await getOrder(orderId)

  if (!order) {
    notFound()
  }

  return (
    <CheckoutPanel locale={locale} initialOrder={toOrderSnapshot(order)} planId={order.plan_id} />
  )
}
