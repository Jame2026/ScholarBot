import type { FeedbackRating, TutorSource } from '@scholarbot/api-client'

export type ChatRole = 'user' | 'assistant'

/** One bubble in the tutor conversation. */
export interface ChatMessage {
  readonly id: string
  readonly role: ChatRole
  readonly content: string
  /** Backend message id, known once the answer is done; needed for feedback. */
  readonly messageId: string | null
  readonly sources: readonly TutorSource[]
  readonly streaming: boolean
  readonly errorKey: string | null
  readonly feedback: FeedbackRating | null
  readonly sentAt: string
}

export type ChatStatus = 'idle' | 'streaming' | 'error'

export interface TutorQuota {
  readonly used: number
  readonly limit: number
}

/** Client-side cap on one answer; the route has its own server timeout. */
export const TUTOR_CLIENT_TIMEOUT_MS = 60_000

export function remainingQuota(quota: TutorQuota): number {
  return Math.max(0, quota.limit - quota.used)
}

export function isQuotaExhausted(quota: TutorQuota): boolean {
  return quota.limit > 0 && remainingQuota(quota) === 0
}

export function createMessage(input: {
  role: ChatRole
  content: string
  streaming?: boolean
}): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: input.role,
    content: input.content,
    messageId: null,
    sources: [],
    streaming: input.streaming ?? false,
    errorKey: null,
    feedback: null,
    sentAt: new Date().toISOString(),
  }
}

export type { TutorSource }
