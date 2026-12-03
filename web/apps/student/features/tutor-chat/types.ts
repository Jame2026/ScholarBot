import type { TutorSource } from '@scholarbot/api-client'

/** Who wrote a chat message. */
export type ChatRole = 'user' | 'assistant'

/** A message rendered in the tutor conversation. */
export interface ChatMessage {
  /** Client-side identifier (stable React key, also used for optimistic rows). */
  readonly id: string
  readonly role: ChatRole
  /** Markdown for assistant messages, plain text for student questions. */
  readonly content: string
  /** Backend message id once the answer is complete; needed for feedback. */
  readonly messageId: string | null
  readonly sources: readonly TutorSource[]
  /** True while an assistant answer is still streaming. */
  readonly streaming: boolean
  /** i18n key when this particular answer failed. */
  readonly errorKey: string | null
  /** Feedback already submitted for this message. */
  readonly feedback: 1 | -1 | null
}

/** Streaming lifecycle of the chat panel. */
export type ChatStatus = 'idle' | 'streaming' | 'error'

/** Daily quota snapshot from `/me` usage. */
export interface TutorQuota {
  readonly used: number
  readonly limit: number
}

/** Upper bound for one answer, mirrored in the SSE Route Handler. */
export const TUTOR_CLIENT_TIMEOUT_MS = 60_000

/** Remaining questions, never negative. */
export function remainingQuota(quota: TutorQuota): number {
  return Math.max(0, quota.limit - quota.used)
}

/** True when the student has used the whole daily allowance. */
export function isQuotaExhausted(quota: TutorQuota): boolean {
  return remainingQuota(quota) === 0
}

/** Creates a user or assistant message row. */
export function createMessage(input: {
  role: ChatRole
  content: string
  streaming?: boolean
  messageId?: string | null
}): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: input.role,
    content: input.content,
    messageId: input.messageId ?? null,
    sources: [],
    streaming: input.streaming ?? false,
    errorKey: null,
    feedback: null,
  }
}

export type { TutorSource }
