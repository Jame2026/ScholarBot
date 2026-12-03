import type { FeedbackRow, LlmRequestLog } from '@scholarbot/api-client';

/** Feature-local types for LLM usage and feedback. */
export type { FeedbackRow, LlmRequestLog };

export const LLM_REQUEST_STATUS_OPTIONS = [
  { value: 'succeeded', labelKey: 'llm.requests.status.succeeded' },
  { value: 'failed', labelKey: 'llm.requests.status.failed' },
] as const;

export const FEEDBACK_RATING_OPTIONS = [
  { value: 'up', labelKey: 'llm.feedback.ratings.up' },
  { value: 'down', labelKey: 'llm.feedback.ratings.down' },
] as const;

/**
 * URL filter value (`up`/`down`) → the API's numeric `rating` value.
 * `null` means "no filter".
 */
export function ratingFilterToNumber(value: 'up' | 'down' | undefined): 1 | -1 | null {
  if (value === 'up') {
    return 1;
  }
  if (value === 'down') {
    return -1;
  }
  return null;
}

/** USD cost from `cost_minor` (minor units, i.e. cents). */
export function costMinorOf(log: Pick<LlmRequestLog, 'cost_minor'>): number | null {
  const parsed = typeof log.cost_minor === 'number' ? log.cost_minor : Number(log.cost_minor);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

export function totalTokensOf(log: Pick<LlmRequestLog, 'tokens_in' | 'tokens_out'>): number {
  return Math.max(0, log.tokens_in) + Math.max(0, log.tokens_out);
}
