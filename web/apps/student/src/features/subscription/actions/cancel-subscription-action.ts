'use server'

import { revalidatePath } from 'next/cache'

import { getUserApiClient } from '@/server/api'
import { isAuthenticated } from '@/server/session'
import { errorMessageKey } from '@/shared/lib/errors'
import { localeSchema } from '@/shared/lib/locale'

export interface CancelSubscriptionResult {
  readonly ok: boolean
  readonly errorKey: string | null
}

/**
 * Cancels at period end.
 *
 * Cancellation changes billing state, so it is a Server Action: session
 * re-checked, no input trusted from the client, and the backend decides the
 * actual transition (the UI only shows `cancel_at_period_end` afterwards).
 */
export async function cancelSubscriptionAction(formData: FormData): Promise<CancelSubscriptionResult> {
  const parsed = localeSchema.safeParse(formData.get('locale'))
  if (!parsed.success) {
    return { ok: false, errorKey: 'errors.validation' }
  }

  if (!(await isAuthenticated())) {
    return { ok: false, errorKey: 'errors.unauthorized' }
  }

  const locale = parsed.data
  const api = getUserApiClient()

  try {
    await api.subscriptions.cancel()
  } catch (error) {
    return { ok: false, errorKey: errorMessageKey(error) }
  }

  revalidatePath(`/${locale}/subscription`)
  revalidatePath(`/${locale}/profile`)

  return { ok: true, errorKey: null }
}
