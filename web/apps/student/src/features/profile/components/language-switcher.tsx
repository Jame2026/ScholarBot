'use client'

import { useTransition } from 'react'

import { useLocale, useTranslations } from 'next-intl'

import type { Locale } from '@scholarbot/i18n'
import { Button } from '@scholarbot/ui'

import { usePathname, useRouter } from '@/i18n/navigation'
import { updateLocaleAction } from '../actions/update-locale-action'

/**
 * Language switcher.
 *
 * Persists the preference with a Server Action (validated locale), then re-renders the
 * current path in the other locale. Both navigation primitives come from
 * `i18n/navigation`, so next-intl owns the prefixing: `usePathname()` yields the path
 * *without* the locale segment and `router.replace(path, { locale })` re-prefixes it,
 * which is why there is no string surgery on `/km/...` here.
 *
 * It lives in the profile feature (the capability that owns preferences) and is imported
 * relatively only by the feature itself, so the feature barrel stays consumable from
 * Server Components without dragging this client module along.
 */
export function LanguageSwitcher() {
  const t = useTranslations('profile')
  const locale = useLocale()
  const pathname = usePathname()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const target: Locale = locale === 'km' ? 'en' : 'km'
  const targetLabel = target === 'km' ? t('languageKm') : t('languageEn')

  const switchLocale = () => {
    startTransition(async () => {
      const formData = new FormData()
      formData.set('locale', target)

      await updateLocaleAction(formData)

      router.replace(pathname, { locale: target })
      router.refresh()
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
