import type { LlmRequestLog } from '@scholarbot/api-client';

/**
 * Feature-local types and helpers for the LLM usage log.
 *
 * The tutor's request log is an operations view: model, prompt version, token
 * counts, cost and latency. Feedback is a separate feature (`features/feedback`)
 * because it is a different question (quality, not spend) with its own filter and
 * its own table.
 */

export type { LlmRequestLog };

export const LLM_REQUEST_STATUS_OPTIONS = [
  { value: 'succeeded', labelKey: 'llm.requests.status.succeeded' },
  { value: 'failed', labelKey: 'llm.requests.status.failed' },
] as const;

/** USD cost from `cost_minor` (minor units, i.e. cents). */
export function costMinorOf(log: Pick<LlmRequestLog, 'cost_minor'>): number | null {
  const parsed = typeof log.cost_minor === 'number' ? log.cost_minor : Number(log.cost_minor);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

export function totalTokensOf(log: Pick<LlmRequestLog, 'tokens_in' | 'tokens_out'>): number {
  return Math.max(0, log.tokens_in) + Math.max(0, log.tokens_out);
}
