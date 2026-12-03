'use server'

import { isAuthenticated } from '@/lib/auth'
import { NO_STORE, getServerApiClient } from '@/lib/api-server'
import { errorMessageKey } from '@/lib/errors'

import { feedbackSchema } from '../schemas/feedbackSchema'

export interface FeedbackActionResult {
  readonly ok: boolean
  /** i18n key for a failure; `null` on success. */
  readonly errorKey: string | null
}

/**
 * Records a thumbs up/down for a tutor answer.
 *
 * Server Action, because it mutates student data: the payload is Zod-validated
 * and the session is re-checked here rather than trusted from the proxy. The
 * backend remains the authority on which messages a student may rate.
 */
export async function sendFeedbackAction(
  messageId: string,
  rating: 1 | -1,
  reason?: string,
): Promise<FeedbackActionResult> {
  if (!(await isAuthenticated())) {
    return { ok: false, errorKey: 'errors.unauthorized' }
  }

  const parsed = feedbackSchema.safeParse({
    message_id: messageId,
    rating,
    comment: reason,
  })

  if (!parsed.success) {
    return { ok: false, errorKey: 'errors.validation' }
  }

  try {
    const api = getServerApiClient(NO_STORE)
    await api.feedback.send(parsed.data.message_id, parsed.data.rating, parsed.data.comment)
  } catch (error) {
    return { ok: false, errorKey: errorMessageKey(error) }
  }

  return { ok: true, errorKey: null }
}
