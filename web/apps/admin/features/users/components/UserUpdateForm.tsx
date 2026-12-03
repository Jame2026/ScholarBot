'use client';

import { useMemo, useState } from 'react';

import { Button, Field, Select, Textarea } from '@scholarbot/ui';

import { useTranslate } from '@/components/LocaleProvider';
import { updateUserAction } from '@/features/users/actions/updateUserAction';
import { USER_REASON_MIN_LENGTH } from '@/features/users/schemas/userSchemas';
import { USER_ROLE_OPTIONS, USER_STATUS_OPTIONS } from '@/features/users/types';
import { useActionRunner } from '@/lib/hooks/useActionRunner';

export interface UserUpdateFormProps {
  userId: string;
  initialRole: 'student' | 'staff' | 'admin';
  initialStatus: 'active' | 'blocked' | 'deleted';
  /** False for `support`: the form is rendered read-only instead of hidden. */
  canManage: boolean;
}

/**
 * Role/status editor for a user account.
 *
 * Deliberately a form rather than a dialog: it is a slow, deliberate edit, and
 * the reason field deserves to stay visible while the change is composed. A
 * reason is mandatory (min length) and is forwarded as the account note so the
 * backend's `audit_logs` row explains why the change happened.
 */
export function UserUpdateForm({
  userId,
  initialRole,
  initialStatus,
  canManage,
}: UserUpdateFormProps) {
  const t = useTranslate();
  const { pending, run } = useActionRunner();
  const [role, setRole] = useState(initialRole);
  const [status, setStatus] = useState(initialStatus);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>();

  const roleOptions = useMemo(
    () => USER_ROLE_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
    [t],
  );
  const statusOptions = useMemo(
    () =>
      USER_STATUS_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) })),
    [t],
  );

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < USER_REASON_MIN_LENGTH) {
      setReasonError(t('validation.minLength', { min: USER_REASON_MIN_LENGTH }));
      return;
    }
    setReasonError(undefined);
    const ok = await run(
      (csrfToken) =>
        updateUserAction({
          userId,
          role,
          status,
          reason: trimmed,
          csrfToken,
        }),
      { successTitle: t('users.update.success') },
    );
    if (ok) {
      setReason('');
    }
  }

  if (!canManage) {
    return (
      <p className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
        {t('common.readOnlyRole')}
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field label={t('users.update.role')} required>
        <Select
          options={roleOptions}
          value={role}
          onValueChange={(value) => setRole((value ?? 'student') as typeof role)}
        />
      </Field>
      <Field label={t('users.update.status')} required>
        <Select
          options={statusOptions}
          value={status}
          onValueChange={(value) => setStatus((value ?? 'active') as typeof status)}
        />
      </Field>
      <Field
        label={t('common.reason')}
        description={t('common.reasonHint', { min: USER_REASON_MIN_LENGTH })}
        error={reasonError}
        required
      >
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={500}
          aria-invalid={reasonError ? true : undefined}
        />
      </Field>
      <div>
        <Button type="submit" loading={pending}>
          {t('users.update.submit')}
        </Button>
      </div>
    </form>
  );
}
