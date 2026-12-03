'use server'

import { revalidatePath } from 'next/cache'

import { NO_STORE, getServerApiClient } from '@/lib/api-server'
import { isAuthenticated } from '@/lib/auth'
import { errorMessageKey } from '@/lib/errors'
import { resolveLocale } from '@/lib/locale'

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
  if (!(await isAuthenticated())) {
    return { ok: false, errorKey: 'errors.unauthorized' }
  }

  const locale = resolveLocale(String(formData.get('locale') ?? ''))
  const api = getServerApiClient(NO_STORE)

  try {
    await api.subscriptions.cancel()
  } catch (error) {
    return { ok: false, errorKey: errorMessageKey(error) }
  }

  revalidatePath(`/${locale}/subscription`)
  revalidatePath(`/${locale}/profile`)

  return { ok: true, errorKey: null }
}
