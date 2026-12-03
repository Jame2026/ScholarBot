'use client';

import { ConfirmReasonDialog } from '@/components/ConfirmReasonDialog';
import { useTranslate } from '@/components/LocaleProvider';
import { cancelSubscriptionAction } from '@/features/subscriptions/actions/cancelSubscriptionAction';
import { SUBSCRIPTION_REASON_MIN_LENGTH } from '@/features/subscriptions/schemas/subscriptionSchemas';

export interface CancelSubscriptionDialogProps {
  subscriptionId: string;
}

/** Confirms a cancellation; the reason is mandatory and audited. */
export function CancelSubscriptionDialog({ subscriptionId }: CancelSubscriptionDialogProps) {
  const t = useTranslate();
  return (
    <ConfirmReasonDialog
      triggerLabel={t('subscriptions.actions.cancel')}
      triggerVariant="danger"
      title={t('subscriptions.cancel.title')}
      description={t('subscriptions.cancel.description')}
      reasonLabel={t('common.reason')}
      minLength={SUBSCRIPTION_REASON_MIN_LENGTH}
      confirmLabel={t('common.confirm')}
      cancelLabel={t('common.cancel')}
      successMessage={t('subscriptions.cancel.success')}
      onConfirm={({ reason }, csrfToken) =>
        cancelSubscriptionAction({ subscriptionId, reason, csrfToken })
      }
    />
  );
}
