'use server'

import { redirect } from 'next/navigation'

import { clearSessionCookie } from '@/lib/session'
import { revokeSession } from '@/lib/auth'
import { resolveLocale } from '@/lib/locale'

/**
 * Signs the student out.
 *
 * The backend session is revoked best-effort, then the httpOnly cookie is
 * cleared, so a failed network call can never leave a usable session behind in
 * the browser. The locale is validated before it is used in the redirect.
 */
export async function logoutAction(formData: FormData): Promise<void> {
  const locale = resolveLocale(String(formData.get('locale') ?? ''))

  await revokeSession()
  await clearSessionCookie()

  redirect(`/${locale}`)
}
