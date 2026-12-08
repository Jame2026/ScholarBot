'use client';

import { ConfirmReasonDialog } from '@admin/shared/components/confirm-reason-dialog';
import { useTranslate } from '@admin/i18n/locale-provider';
import { cancelSubscriptionAction } from '../actions/cancel-subscription-action';
import { SUBSCRIPTION_REASON_MIN_LENGTH } from '../schemas/subscription-schemas';

export interface CancelSubscriptionDialogProps {
  subscriptionId: string;
}

/** Confirms a cancellation; the reason is mandatory and audited. */
export function CancelSubscriptionDialog({ subscriptionId }: CancelSubscriptionDialogProps) {
  const t = useTranslate();
  return (
    <ConfirmReasonDialog
      triggerLabel={t('ui.subscriptions.cancel')}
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
