import { describe, expect, it } from 'vitest';

import { describeAuditChange, formatDurationMs } from './audit';

describe('describeAuditChange', () => {
  it('reads the reason and a from/to transition', () => {
    expect(
      describeAuditChange({ reason: 'Reviewed formulas', from: 'draft', to: 'published' }),
    ).toEqual({ reason: 'Reviewed formulas', before: 'draft', after: 'published' });
  });

  it('joins before/after role lists', () => {
    expect(
      describeAuditChange({ before: ['student'], after: ['content_editor', 'student'] }),
    ).toEqual({ reason: null, before: 'student', after: 'content_editor, student' });
  });

  it('tolerates missing or odd metadata', () => {
    expect(describeAuditChange(null)).toEqual({ reason: null, before: null, after: null });
    expect(describeAuditChange({ reason: 42, amount_minor: 300 })).toEqual({
      reason: null,
      before: null,
      after: null,
    });
  });
});

describe('formatDurationMs', () => {
  it('formats sub-minute, minute and missing durations', () => {
    expect(formatDurationMs(850)).toBe('0.9s');
    expect(formatDurationMs(14_000)).toBe('14s');
    expect(formatDurationMs(65_000)).toBe('1m 05s');
    expect(formatDurationMs(null)).toBe('—');
  });
});
