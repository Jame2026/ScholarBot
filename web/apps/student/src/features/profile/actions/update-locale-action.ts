'use server'

import { revalidatePath } from 'next/cache'

import { setLocalePreference } from '@/server/preferences'
import { isAuthenticated } from '@/server/session'
import { localeSchema } from '@/shared/lib/locale'

export interface UpdateLocaleResult {
  readonly ok: boolean
  readonly errorKey: string | null
}

/**
 * Persists the student's language preference.
 *
 * A Server Action rather than a plain link so the value is validated before anything is
 * stored: an arbitrary string must never become the locale cookie. The cookie itself is
 * written by `server/preferences`, where app code is allowed to touch cookies.
 */
export async function updateLocaleAction(formData: FormData): Promise<UpdateLocaleResult> {
  const parsed = localeSchema.safeParse(formData.get('locale'))

  if (!parsed.success) {
    return { ok: false, errorKey: 'errors.validation' }
  }

  const requested = parsed.data

  await setLocalePreference(requested)

  // Only a signed-in student has a profile screen to revalidate.
  if (await isAuthenticated()) {
    revalidatePath(`/${requested}/profile`)
  }

  return { ok: true, errorKey: null }
}
