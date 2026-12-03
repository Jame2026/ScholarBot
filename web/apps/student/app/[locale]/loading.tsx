import { Skeleton } from '@scholarbot/ui'

/**
 * Locale-wide loading skeleton.
 *
 * Kept deliberately generic: it covers marketing pages and the app shell so a
 * slow first paint never shows an empty screen on a 3G connection.
 */
export default function LocaleLoading() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-10" aria-busy="true">
      <Skeleton variant="rect" className="h-8 w-2/3" />
      <Skeleton lines={3} />
      <Skeleton variant="rect" className="h-40 w-full" />
    </div>
  )
}
