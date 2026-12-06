import { notFound } from 'next/navigation'

import { CheckoutPanel, getOrder, toOrderSnapshot } from '@/features/checkout'
import { enableLocale } from '@/server/i18n'
import { isValidLocale } from '@/shared/lib/locale'

interface CheckoutPageProps {
  readonly params: Promise<{ locale: string; orderId: string }>
}

/** Status page for an existing order (e.g. after returning from the bank app). */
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
    <div className="mx-auto w-full max-w-xl">
      <CheckoutPanel locale={locale} order={toOrderSnapshot(order)} />
    </div>
  )
}
