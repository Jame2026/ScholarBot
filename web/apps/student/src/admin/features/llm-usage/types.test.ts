import { describe, expect, it } from 'vitest';

import { formatMicroUsd, summarizeRequests } from './types';

const row = (latency_ms: number, cost_micro_usd: number, status: 'succeeded' | 'failed' | 'timeout' = 'succeeded') => ({
  latency_ms,
  cost_micro_usd,
  status,
});

describe('summarizeRequests', () => {
  it('sums cost, counts non-successes and takes the nearest-rank p95 latency', () => {
    const rows = Array.from({ length: 20 }, (_, index) => row((index + 1) * 100, 1000));
    rows[19] = row(9000, 1000, 'timeout');
    rows[3] = row(400, 1000, 'failed');
    expect(summarizeRequests(rows)).toEqual({ count: 20, failed: 2, costMicroUsd: 20_000, p95LatencyMs: 1900 });
  });

  it('returns nulls for an empty page', () => {
    expect(summarizeRequests([])).toEqual({ count: 0, failed: 0, costMicroUsd: 0, p95LatencyMs: null });
  });
});

describe('formatMicroUsd', () => {
  it('shows cents precision for normal amounts and more digits for tiny ones', () => {
    expect(formatMicroUsd(2_500_000)).toBe('$2.50');
    expect(formatMicroUsd(2400)).toBe('$0.0024');
    expect(formatMicroUsd(0)).toBe('$0.00');
  });
});
