'use client'

import { useEffect } from 'react'

import type { Locale } from '@scholarbot/i18n'

export interface Props {
  readonly locale: Locale
}

/**
 * Keeps the document language in sync with the locale segment.
 *
 * Next.js 16 requires `<html>` in the root layout, which sits above `[locale]`,
 * so the server-rendered document starts in the default locale. This tiny client
 * component corrects `lang` for English pages — needed for screen readers,
 * hyphenation and Khmer-specific typography rules.
 */
export function DocumentLocaleSync({ locale }: Props) {
  useEffect(() => {
    const root = document.documentElement

    if (root.lang !== locale) {
      root.lang = locale
    }

    root.dataset.locale = locale
  }, [locale])

  return null
}
