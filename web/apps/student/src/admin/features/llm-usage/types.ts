import type { LlmRequestLog } from '@scholarbot/api-client';

import { LLM_REQUEST_STATUSES } from '@admin/shared/lib/filters';

export type { LlmRequestLog };

export const LLM_REQUEST_STATUS_OPTIONS = LLM_REQUEST_STATUSES.map((value) => ({
  value,
  labelKey: `ui.status.${value}`,
}));

export interface RequestSummary {
  count: number;
  failed: number;
  costMicroUsd: number;
  p95LatencyMs: number | null;
}

/** Page-level metrics: cost, non-successful calls and nearest-rank p95 latency. */
export function summarizeRequests(
  rows: ReadonlyArray<Pick<LlmRequestLog, 'latency_ms' | 'cost_micro_usd' | 'status'>>,
): RequestSummary {
  const latencies = rows.map((row) => row.latency_ms).sort((a, b) => a - b);
  const rank = Math.ceil(0.95 * latencies.length);
  return {
    count: rows.length,
    failed: rows.filter((row) => row.status !== 'succeeded').length,
    costMicroUsd: rows.reduce((total, row) => total + row.cost_micro_usd, 0),
    p95LatencyMs: latencies.length === 0 ? null : (latencies[rank - 1] ?? null),
  };
}

/** Model cost is stored in micro-USD; tiny per-call costs keep four decimals. */
export function formatMicroUsd(micro: number): string {
  const dollars = micro / 1_000_000;
  const digits = dollars === 0 || dollars >= 0.01 ? 2 : 4;
  return '$' + dollars.toFixed(digits);
}
