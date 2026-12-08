import { describe, expect, it } from 'vitest';

import {
  actionLabelKey,
  AUDIT_ACTION_OPTIONS,
  AUDIT_SUBJECT_TYPE_OPTIONS,
  metadataRows,
} from '@admin/features/audit-log/types';

/**
 * The audit log is the evidence trail for sensitive staff actions, so the
 * rendering helpers must be lossless and defensive: an unknown action keeps its
 * stable id, metadata is flattened without dropping keys, and a malformed value
 * renders as a placeholder instead of crashing the table.
 */
describe('actionLabelKey', () => {
  it('maps every action the catalogs cover', () => {
    for (const option of AUDIT_ACTION_OPTIONS) {
      expect(actionLabelKey(option.value)).toBe(option.labelKey);
    }
  });

  it('returns undefined for an action this dashboard does not translate yet', () => {
    expect(actionLabelKey('payment.something_new')).toBeUndefined();
  });

  it('uses the same stable backend action ids the audit service writes', () => {
    // Values come from `internal/modules/admin` `Action*` constants; a rename
    // there would silently degrade the label, so the ids are pinned here.
    const values = AUDIT_ACTION_OPTIONS.map((option) => option.value);
    expect(values).toContain('payment.refund_issued');
    expect(values).toContain('subscription.manually_activated');
    expect(values).toContain('lesson.published');
    expect(values).toContain('channel_post.dispatched');
    expect(values).toContain('user.role_granted');
    expect(values).toContain('user.role_revoked');
    expect(values).not.toContain('user.role_changed');
  });
});

describe('AUDIT_SUBJECT_TYPE_OPTIONS', () => {
  it('matches the subject types the backend records', () => {
    const values = AUDIT_SUBJECT_TYPE_OPTIONS.map((option) => option.value);
    expect(values).toEqual([
      'order',
      'subscription',
      'user',
      'lesson',
      'channel_post',
      'ingestion',
    ]);
  });
});

describe('metadataRows', () => {
  it('returns no rows for missing metadata', () => {
    expect(metadataRows(null)).toEqual([]);
    expect(metadataRows(undefined)).toEqual([]);
    expect(metadataRows({})).toEqual([]);
  });

  it('flattens values to displayable strings, sorted by key', () => {
    const rows = metadataRows({ reason: 'duplicate charge', amount_minor: 2500 });
    expect(rows).toEqual([
      { key: 'amount_minor', value: '2500' },
      { key: 'reason', value: 'duplicate charge' },
    ]);
  });

  it('renders booleans and nulls without dropping the key', () => {
    expect(metadataRows({ manual: true, note: null })).toEqual([
      { key: 'manual', value: 'true' },
      { key: 'note', value: '—' },
    ]);
  });

  it('serialises nested objects instead of leaking "[object Object]"', () => {
    const rows = metadataRows({ context: { plan: 'monthly_pro' } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.value).toBe('{"plan":"monthly_pro"}');
  });
});
