import { RouteLoading } from '@/shared/components/route-loading'

/**
 * Locale-wide loading skeleton.
 *
 * Kept deliberately generic: it covers marketing pages and the app shell so a slow
 * first paint never shows an empty screen on a 3G connection.
 */
export default function LocaleLoading() {
  return <RouteLoading variant="list" contained />
}