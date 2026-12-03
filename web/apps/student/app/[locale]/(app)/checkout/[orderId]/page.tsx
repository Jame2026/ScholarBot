import { notFound } from 'next/navigation'

import { CheckoutPanel, getOrder, toOrderSnapshot } from '@/features/checkout'
import { enableLocale } from '@/lib/i18n-server'
import { isValidLocale } from '@/lib/locale'

interface CheckoutPageProps {
  readonly params: Promise<{ locale: string; orderId: string }>
}

/**
 * Checkout screen.
 *
 * The order is read with `no-store` on the server, then handed to the client
 * poller. Payment success is decided only by later `GET /orders/{id}` responses —
 * never by this page's URL or an `order` query flag.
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
