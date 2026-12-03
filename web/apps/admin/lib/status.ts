/**
 * Domain status → presentation mapping.
 *
 * Kept as a pure module so statuses never leak raw API values into the UI (a
 * Khmer reader must never see "past_due"), and so the mapping is unit tested
 * instead of being re-implemented inside four table components.
 */

export type StatusTone = 'primary' | 'neutral' | 'success' | 'warning' | 'danger' | 'info';

const STATUS_TONES: Record<string, StatusTone> = {
  // lifecycle: healthy
  active: 'success',
  paid: 'success',
  published: 'success',
  succeeded: 'success',
  sent: 'success',
  ok: 'success',
  up: 'success',
  member: 'success',
  // lifecycle: neutral / not yet started
  created: 'neutral',
  draft: 'neutral',
  skipped: 'neutral',
  filtered: 'neutral',
  canceled: 'neutral',
  cancelled: 'neutral',
  // lifecycle: in progress
  pending: 'warning',
  awaiting_payment: 'warning',
  past_due: 'warning',
  held: 'warning',
  timeout: 'warning',
  sending: 'info',
  running: 'info',
  scheduled: 'info',
  refunded: 'info',
  updated: 'info',
  // lifecycle: terminal failure
  failed: 'danger',
  expired: 'danger',
  deleted: 'danger',
  blocked: 'danger',
  error: 'danger',
  down: 'danger',
  suspended: 'danger',
  removed: 'danger',
  invited: 'warning',
};

export function toneForStatus(status: string | null | undefined): StatusTone {
  if (!status) {
    return 'neutral';
  }
  return STATUS_TONES[status.trim().toLowerCase()] ?? 'neutral';
}

/** `awaiting_payment` → `awaitingPayment` so it can address a catalog leaf. */
export function camelizeStatus(status: string): string {
  return status
    .trim()
    .toLowerCase()
    .replace(/[_\-\s]+([a-z0-9])/g, (_match, char: string) => char.toUpperCase());
}

/**
 * Catalog key for a status label, e.g. `labelKeyForStatus('orders', 'awaiting_payment')`
 * → `orders.status.awaitingPayment`. Callers fall back to the raw value through
 * `translate()`'s key-passthrough when a catalog entry is missing.
 */
export function labelKeyForStatus(area: string, status: string): string {
  return `${area}.status.${camelizeStatus(status)}`;
}

export function labelKeyForRole(role: string | null | undefined): string {
  if (!role) {
    return 'common.unknown';
  }
  const normalized = role.trim().toLowerCase();
  if (normalized === 'staff' || normalized === 'support') {
    return 'roles.support';
  }
  if (normalized === 'admin' || normalized === 'administrator') {
    return 'roles.admin';
  }
  return 'roles.student';
}

/** Human-readable token/cost summaries for the LLM tables. */
export function totalTokens(inputTokens: number, outputTokens: number): number {
  return Math.max(0, inputTokens) + Math.max(0, outputTokens);
}
