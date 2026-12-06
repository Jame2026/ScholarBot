import type { IsoDateTime } from '@scholarbot/api-client';

/**
 * Audit-log types and helpers.
 *
 * `audit_logs` is append-only and backend-owned (`ARCHITECTURE.md`): the dashboard
 * only reads it. The API has no typed client method for it yet, so the wire shape
 * is declared here and mapped explicitly from `GET /admin/v1/audit-logs`, whose
 * resource is `{ id, action, subject_type, subject_id, metadata, created_at }`.
 */

/** One append-only staff-action record, as the API sends it. */
export interface AuditLogEntry {
  /** Numeric row id, serialised as a string by the API. */
  id: string;
  /** Staff member who performed the action, when the row records one. */
  actor_public_id: string | null;
  /** Stable action identifier, e.g. `payment.refund_issued`. */
  action: string;
  /** Resource kind the action targeted (`order`, `user`, `lesson`, …). */
  subject_type: string;
  subject_id: string;
  /** Free-form, action-specific context written by the backend. */
  metadata: Record<string, unknown>;
  created_at: IsoDateTime;
}

export const AUDIT_SUBJECT_TYPE_OPTIONS = [
  { value: 'order', labelKey: 'auditLog.subjectTypes.order' },
  { value: 'subscription', labelKey: 'auditLog.subjectTypes.subscription' },
  { value: 'user', labelKey: 'auditLog.subjectTypes.user' },
  { value: 'lesson', labelKey: 'auditLog.subjectTypes.lesson' },
  { value: 'channel_post', labelKey: 'auditLog.subjectTypes.channelPost' },
  { value: 'ingestion', labelKey: 'auditLog.subjectTypes.ingestion' },
] as const;

export const AUDIT_ACTION_OPTIONS = [
  { value: 'payment.refund_issued', labelKey: 'auditLog.actions.refundIssued' },
  { value: 'subscription.manually_activated', labelKey: 'auditLog.actions.subscriptionActivated' },
  { value: 'subscription.cancelled_by_staff', labelKey: 'auditLog.actions.subscriptionCancelled' },
  { value: 'lesson.published', labelKey: 'auditLog.actions.lessonPublished' },
  { value: 'lesson.unpublished', labelKey: 'auditLog.actions.lessonUnpublished' },
  { value: 'user.role_granted', labelKey: 'auditLog.actions.userRoleGranted' },
  { value: 'user.role_revoked', labelKey: 'auditLog.actions.userRoleRevoked' },
  { value: 'user.blocked', labelKey: 'auditLog.actions.userBlocked' },
  { value: 'user.unblocked', labelKey: 'auditLog.actions.userUnblocked' },
  { value: 'channel_post.dispatched', labelKey: 'auditLog.actions.channelPostDispatched' },
  { value: 'ingestion.run_triggered', labelKey: 'auditLog.actions.ingestionTriggered' },
] as const;

/**
 * Catalog key for a known action, or `undefined` for one this dashboard does not
 * translate yet. The UI falls back to the raw action id — staff are internal
 * operators and an untranslated *identifier* is far more useful than a generic
 * "unknown action", but it is never presented as prose.
 */
export function actionLabelKey(action: string): string | undefined {
  return AUDIT_ACTION_OPTIONS.find((option) => option.value === action)?.labelKey;
}

/**
 * Metadata is written by the backend per action and may contain arbitrary keys, so
 * it is flattened into `key: value` rows for display instead of being dumped as
 * JSON. `null`/objects are stringified defensively: a malformed blob must not break
 * the table (the API already decodes it to `{}` on failure).
 */
export function metadataRows(metadata: Record<string, unknown> | null | undefined): {
  key: string;
  value: string;
}[] {
  if (!metadata) {
    return [];
  }
  return Object.entries(metadata)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => ({ key, value: formatMetadataValue(value) }));
}

function formatMetadataValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return '—';
  }
}
