'use client'

import { useTranslations } from 'next-intl'

import { Button, Spinner } from '@scholarbot/ui'

import { publicEnv } from '@/lib/env'

import { useTelegramAuth } from '../hooks/useTelegramAuth'

/**
 * Sign-in affordance.
 *
 * Inside Telegram the handshake happens automatically from `initData`; in a normal
 * browser the student is sent to the bot, which issues the one-time login code
 * that the browser callback exchanges for the same httpOnly cookie.
 */
export function TelegramSignInPrompt() {
  const t = useTranslations()
  const miniapp = useTranslations('miniapp')
  const { status, errorKey, isTelegram, authenticate } = useTelegramAuth()

  const botUsername = publicEnv.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME

  if (status === 'authenticating') {
    return (
      <div className="flex items-center gap-2 text-sm text-foreground-muted">
        <Spinner size="sm" label={t('common.loading')} />
        <span>{t('common.loading')}</span>
      </div>
    )
  }

  if (isTelegram) {
    return (
      <div className="space-y-2">
        {errorKey ? (
          <p role="alert" className="text-sm text-danger-600">
            {miniapp('authFailed')}
          </p>
        ) : null}
        <Button
          variant="primary"
          size="md"
          fullWidth
          onClick={() => void authenticate()}
        >
          {miniapp('retryAuth')}
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed text-foreground-muted">{t('auth.telegramUnavailableHint')}</p>
      {botUsername ? (
        <Button
          variant="primary"
          size="md"
          fullWidth
          render={<a href={`https://t.me/${botUsername}`} rel="noreferrer noopener" target="_blank" />}
        >
          {t('auth.signIn.telegramButton')}
        </Button>
      ) : (
        <p className="text-sm text-warning-600">{t('auth.telegramUnavailable')}</p>
      )}
    </div>
  )
}
