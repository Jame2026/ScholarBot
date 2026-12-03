'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'

import { isLocale } from '@scholarbot/i18n'

import { isAuthenticated } from '@/lib/auth'

const LOCALE_COOKIE = 'NEXT_LOCALE'

export interface UpdateLocaleResult {
  readonly ok: boolean
  readonly errorKey: string | null
}

/**
 * Persists the student's language preference.
 *
 * The cookie is what next-intl's negotiation reads on the next visit, so the
 * choice survives even though the URL always carries an explicit locale prefix.
 * The action is a Server Action (not a link) so the value is validated before it
 * is stored.
 */
export async function updateLocaleAction(formData: FormData): Promise<UpdateLocaleResult> {
  const requested = String(formData.get('locale') ?? '')

  if (!isLocale(requested)) {
    return { ok: false, errorKey: 'errors.validation' }
  }

  const store = await cookies()
  store.set({
    name: LOCALE_COOKIE,
    value: requested,
    path: '/',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365,
  })

  if (await isAuthenticated()) {
    revalidatePath(`/${requested}/profile`)
  }

  return { ok: true, errorKey: null }
}
