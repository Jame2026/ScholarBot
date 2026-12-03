'use client'

import { useTransition } from 'react'

import { useLocale, useTranslations } from 'next-intl'

import { Button } from '@scholarbot/ui'
import type { Locale } from '@scholarbot/i18n'

import { usePathname, useRouter } from '@/i18n/navigation'

import { updateLocaleAction } from '../actions/updateLocaleAction'

/**
 * Language switcher.
 *
 * Persists the preference with a Server Action (validated locale) and then
 * navigates to the same page in the other locale prefix, so the URL always
 * matches the visible language.
 */
export function LanguageSwitcher() {
  const t = useTranslations('profile')
  const locale = useLocale()
  const router = useRouter()
  const pathname = usePathname()
  const [isPending, startTransition] = useTransition()

  const target: Locale = locale === 'km' ? 'en' : 'km'
  const targetLabel = target === 'km' ? t('languageKm') : t('languageEn')

  const switchLocale = () => {
    startTransition(async () => {
      const formData = new FormData()
      formData.set('locale', target)
      await updateLocaleAction(formData)
      router.replace(pathname, { locale: target })
    })
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      loading={isPending}
      aria-label={`${t('language')}: ${targetLabel}`}
      onClick={switchLocale}
    >
      {targetLabel}
    </Button>
  )
}
