import { describe, expect, it } from 'vitest';

import { labelKeyForRole, labelKeyForStatus, toneForStatus } from './status';

describe('labelKeyForRole', () => {
  it('labels every backend role instead of collapsing unknown ones to student', () => {
    expect(labelKeyForRole('owner')).toBe('roles.owner');
    expect(labelKeyForRole('content_editor')).toBe('roles.contentEditor');
    expect(labelKeyForRole('admin')).toBe('roles.admin');
    expect(labelKeyForRole('support')).toBe('roles.support');
    expect(labelKeyForRole('student')).toBe('roles.student');
  });

  it('keeps the legacy staff alias and handles a missing role', () => {
    expect(labelKeyForRole('staff')).toBe('roles.support');
    expect(labelKeyForRole(null)).toBe('common.unknown');
  });
});

describe('backend statuses', () => {
  it('tones the order, run and request statuses the API actually returns', () => {
    expect(toneForStatus('awaiting_payment')).toBe('warning');
    expect(toneForStatus('completed')).toBe('success');
    expect(toneForStatus('timeout')).toBe('danger');
    expect(toneForStatus('past_due')).toBe('warning');
  });

  it('builds camel-cased catalog keys', () => {
    expect(labelKeyForStatus('ui', 'awaiting_payment')).toBe('ui.status.awaitingPayment');
  });
});
