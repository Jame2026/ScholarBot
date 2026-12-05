import type { Locale } from '@scholarbot/i18n'

/**
 * Picks the Khmer or English variant of a catalog string.
 *
 * Content is Khmer-first; English is a progressive enhancement and may be
 * missing, in which case Khmer is shown rather than an empty element.
 */
export function localizedText(locale: Locale, km: string | null, en: string | null): string {
  if (locale === 'en') {
    return en ?? km ?? ''
  }

  return km ?? en ?? ''
}
