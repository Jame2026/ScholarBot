'use client';

import { useId, useState } from 'react';

import { Button, Dialog, Field, Input, Textarea } from '@scholarbot/ui';

import { useTranslate } from '@/components/LocaleProvider';
import { activateSubscriptionAction } from '@/features/subscriptions/actions/activateSubscriptionAction';
import { SUBSCRIPTION_REASON_MIN_LENGTH } from '@/features/subscriptions/schemas/subscriptionSchemas';
import { useActionRunner } from '@/lib/hooks/useActionRunner';

export interface ActivateSubscriptionDialogProps {
  subscriptionId: string;
  /** Current plan code, used only as an input hint (never as the value). */
  planCode: string;
}

/**
 * Manual activation dialog: plan id + mandatory reason.
 *
 * The plan is a backend id, not a free-text name: the dialog asks for the `plan_id`
 * because the admin API activates against `plan_id` and the UI must not invent plan
 * logic (FRONTEND_ARCHITECTURE §4: pricing/entitlements live in the backend).
 */
export function ActivateSubscriptionDialog({
  subscriptionId,
  planCode,
}: ActivateSubscriptionDialogProps) {
  const t = useTranslate();
  const { pending, run } = useActionRunner();
  const planId = useId();
  const reasonId = useId();

  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState('');
  const [reason, setReason] = useState('');
  const [planError, setPlanError] = useState<string | undefined>();
  const [reasonError, setReasonError] = useState<string | undefined>();

  function handleOpenChange(nextOpen: boolean) {
    if (pending) {
      return;
    }
    setOpen(nextOpen);
    if (!nextOpen) {
      setPlan('');
      setReason('');
      setPlanError(undefined);
      setReasonError(undefined);
    }
  }

  async function handleConfirm() {
    let hasError = false;
    if (plan.trim().length === 0) {
      setPlanError(t('subscriptions.activate.planRequired'));
      hasError = true;
    } else {
      setPlanError(undefined);
    }
    if (reason.trim().length < SUBSCRIPTION_REASON_MIN_LENGTH) {
      setReasonError(t('validation.minLength', { min: SUBSCRIPTION_REASON_MIN_LENGTH }));
      hasError = true;
    } else {
      setReasonError(undefined);
    }
    if (hasError) {
      return;
    }

    const ok = await run(
      (csrfToken) =>
        activateSubscriptionAction({
          subscriptionId,
          planId: plan.trim(),
          reason: reason.trim(),
          csrfToken,
        }),
      { successTitle: t('subscriptions.activate.success') },
    );
    if (ok) {
      handleOpenChange(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      trigger={
        <Button variant="secondary" size="sm">
          {t('subscriptions.actions.activate')}
        </Button>
      }
      title={t('subscriptions.activate.title')}
      description={t('subscriptions.activate.description')}
      footer={
        <>
          <Button variant="ghost" onClick={() => handleOpenChange(false)} disabled={pending}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" loading={pending} onClick={handleConfirm}>
            {t('common.confirm')}
          </Button>
        </>
      }
      size="sm"
    >
      <div className="flex flex-col gap-4">
        <Field
          label={t('subscriptions.activate.planIdLabel')}
          description={planCode}
          error={planError}
          required
          id={planId}
        >
          <Input
            id={planId}
            value={plan}
            onChange={(event) => setPlan(event.target.value)}
            maxLength={64}
            aria-invalid={planError ? true : undefined}
          />
        </Field>
        <Field
          label={t('common.reason')}
          description={t('common.reasonHint', { min: SUBSCRIPTION_REASON_MIN_LENGTH })}
          error={reasonError}
          required
          id={reasonId}
        >
          <Textarea
            id={reasonId}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            maxLength={500}
            aria-invalid={reasonError ? true : undefined}
          />
        </Field>
      </div>
    </Dialog>
  );
}
