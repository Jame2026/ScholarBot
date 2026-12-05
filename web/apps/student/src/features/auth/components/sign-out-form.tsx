'use client'

import { useTranslations } from 'next-intl'

import { Button } from '@scholarbot/ui'

import { logoutAction } from '../actions/logout-action'

export interface Props {
  readonly locale: string
}

/**
 * Sign-out control.
 *
 * Submits to the `logoutAction` Server Action, which revokes the backend session
 * and clears the httpOnly cookie. There is no token in the browser to clear.
 */
export function SignOutForm({ locale }: Props) {
  const t = useTranslations('auth')

  return (
    <form action={logoutAction}>
      <input type="hidden" name="locale" value={locale} />
      <Button type="submit" variant="ghost" size="sm">
        {t('signOut')}
      </Button>
    </form>
  )
}
