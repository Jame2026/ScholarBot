/** Reads the human parts of an audit entry's free-form metadata. */
export interface AuditChange {
  reason: string | null;
  before: string | null;
  after: string | null;
}

function asText(value: unknown): string | null {
  if (typeof value === 'string' && value.trim() !== '') {
    return value;
  }
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
    return value.join(', ');
  }
  return null;
}

export function describeAuditChange(metadata: Record<string, unknown> | null | undefined): AuditChange {
  const data = metadata ?? {};
  return {
    reason: asText(data.reason),
    before: asText(data.before) ?? asText(data.from),
    after: asText(data.after) ?? asText(data.to),
  };
}

/** `14s`, `1m 05s`, `0.9s`; em dash when the run has not finished. */
export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) {
    return '—';
  }
  if (ms < 1000) {
    return `${(Math.round(ms / 100) / 10).toFixed(1)}s`;
  }
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`;
}
