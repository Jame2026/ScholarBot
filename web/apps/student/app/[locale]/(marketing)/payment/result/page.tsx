import { notFound } from 'next/navigation'

import { PaymentResultPanel } from '@/features/public-site'
import { getOrder } from '@/features/checkout'
import { enableLocale } from '@/lib/i18n-server'
import { isValidLocale } from '@/lib/locale'

interface PaymentResultPageProps {
  readonly params: Promise<{ locale: string }>
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * Gateway return page.
 *
 * The query string only names the order to look at — it is never evidence of
 * payment. The displayed state is whatever `GET /orders/{id}` reports
 * (FRONTEND_ARCHITECTURE.md §9.3), fetched with `no-store` so a webhook that
 * arrived moments ago is visible immediately.
 */
export default async function PaymentResultPage({
  params,
  searchParams,
}: PaymentResultPageProps) {
  const { locale: raw } = await params
  const { order } = await searchParams

  if (!isValidLocale(raw)) {
    notFound()
  }

  const locale = enableLocale(raw)
  const orderId = typeof order === 'string' && order.length > 0 ? order : null
  const orderData = orderId ? await getOrder(orderId) : null

  return <PaymentResultPanel locale={locale} order={orderData} />
}
