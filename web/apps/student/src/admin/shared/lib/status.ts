/**
 * Domain status → presentation mapping.
 *
 * Kept as a pure module so raw API values never leak into the UI (a Khmer reader
 * must never see "past_due"), and so the mapping is unit tested instead of being
 * re-implemented inside four table components.
 *
 * The keys are the exact API literals from `@scholarbot/api-client`
 * (subscription `active|grace|expired|cancelled`, order
 * `pending|paid|failed|expired|refunded`, lesson `draft|review|published`,
 * ingestion `…|partial`, channel post `…|dispatched`, LLM `succeeded|failed`).
 */

export type StatusTone = 'primary' | 'neutral' | 'success' | 'warning' | 'danger' | 'info';

const STATUS_TONES: Record<string, StatusTone> = {
  // healthy / terminal-success
  active: 'success',
  paid: 'success',
  published: 'success',
  succeeded: 'success',
  dispatched: 'success',
  up: 'success',
  // neutral / not started / historical
  pending: 'warning',
  draft: 'neutral',
  review: 'info',
  created: 'neutral',
  cancelled: 'neutral',
  canceled: 'neutral',
  skipped: 'neutral',
  // in progress
  running: 'info',
  scheduled: 'info',
  awaiting_payment: 'warning',
  past_due: 'warning',
  completed: 'success',
  updated: 'info',
  unchanged: 'neutral',
  sent: 'success',
  timeout: 'danger',
  refused: 'warning',
  grace: 'warning',
  partial: 'warning',
  // money returned
  refunded: 'info',
  // terminal failure
  failed: 'danger',
  expired: 'danger',
  deleted: 'danger',
  blocked: 'danger',
  suspended: 'danger',
  down: 'danger',
};

export function toneForStatus(status: string | null | undefined): StatusTone {
  if (!status) {
    return 'neutral';
  }
  return STATUS_TONES[status.trim().toLowerCase()] ?? 'neutral';
}

/** `past_due` → `pastDue` so it can address a catalog leaf. */
export function camelizeStatus(status: string): string {
  return status
    .trim()
    .toLowerCase()
    .replace(/[_\-\s]+([a-z0-9])/g, (_match, char: string) => char.toUpperCase());
}

/**
 * Catalog key for a status label, e.g. `labelKeyForStatus('orders', 'paid')`
 * → `orders.status.paid`. Callers fall back to the raw value through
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
  if (normalized === 'administrator') {
    return 'roles.admin';
  }
  return `roles.${camelizeStatus(normalized)}`;
}

/** Feedback ratings are stored as `1 | -1` but rendered as `up` / `down`. */
export function ratingToSlug(rating: number | string | null | undefined): 'up' | 'down' | 'unknown' {
  if (rating === 1 || rating === '1' || rating === 'up') {
    return 'up';
  }
  if (rating === -1 || rating === '-1' || rating === 'down') {
    return 'down';
  }
  return 'unknown';
}

export function totalTokens(tokensIn: number, tokensOut: number): number {
  return Math.max(0, tokensIn) + Math.max(0, tokensOut);
}
