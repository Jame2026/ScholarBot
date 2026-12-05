'use client'

import { useEffect } from 'react'

import { useTranslations } from 'next-intl'

import type { Locale } from '@scholarbot/i18n'

import { useRouter } from 'next/navigation'

import { TelegramSignInPrompt } from '@/features/auth'
import { useTelegram } from '@/providers/telegram-provider'
import { LinkButton } from '@/shared/components/link-button'
import { resolveStartAppRoute } from '@/shared/lib/start-app'

export interface Props {
  readonly locale: Locale
}

/**
 * Mini App entry screen.
 *
 * If the bot opened the Mini App with a `startapp` payload, the student is
 * forwarded straight to the target screen (lesson, plan or checkout); otherwise
 * they get the quick actions. Telegram's MainButton mirrors the primary action and
 * disappears in a normal browser.
 */
export function MiniAppHome({ locale }: Props) {
  const t = useTranslations()
  const router = useRouter()
  const { startParam, isTelegram, controls } = useTelegram()
  const { target, href } = resolveStartAppRoute(startParam, locale)

  useEffect(() => {
    if (target && href !== `/${locale}`) {
      router.replace(href)
    }
  }, [href, locale, router, target])

  useEffect(() => {
    if (!isTelegram) {
      return
    }

    controls.showMainButton({
      text: t('miniapp.mainButton.start'),
      onClick: () => router.push(`/${locale}/tutor`),
    })

    return () => {
      controls.hideMainButton()
    }
  }, [controls, isTelegram, locale, router, t])

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold leading-relaxed">{t('auth.welcomeBack')}</h1>
        <p className="text-sm leading-relaxed text-foreground-muted">
          {t('marketing.hero.subtitle')}
        </p>
      </header>

      <TelegramSignInPrompt />

      <nav className="grid gap-2" aria-label={t('nav.mainLabel')}>
        <LinkButton href={`/${locale}/lessons`} variant="primary" size="md" fullWidth>
          {t('nav.lessons')}
        </LinkButton>
        <LinkButton href={`/${locale}/tutor`} variant="secondary" size="md" fullWidth>
          {t('nav.tutor')}
        </LinkButton>
        <LinkButton href={`/${locale}/subscription`} variant="ghost" size="md" fullWidth>
          {t('nav.subscription')}
        </LinkButton>
      </nav>
    </div>
  )
}
