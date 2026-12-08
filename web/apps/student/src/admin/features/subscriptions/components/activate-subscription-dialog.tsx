'use client';

import { useTranslate } from '@admin/i18n/locale-provider';
import { ConfirmReasonDialog } from '@admin/shared/components/confirm-reason-dialog';
import { activateSubscriptionAction } from '../actions/activate-subscription-action';
import { SUBSCRIPTION_REASON_MIN_LENGTH } from '../schemas/subscription-schemas';

export interface ActivateSubscriptionDialogProps {
  subscriptionId: string;
}

/** Manual activation (e.g. a payment confirmed outside the gateway); audited. */
export function ActivateSubscriptionDialog({ subscriptionId }: ActivateSubscriptionDialogProps) {
  const t = useTranslate();
  return (
    <ConfirmReasonDialog
      triggerLabel={t('ui.subscriptions.activate')}
      triggerVariant="secondary"
      title={t('subscriptions.activate.title')}
      description={t('subscriptions.activate.description')}
      reasonLabel={t('common.reason')}
      minLength={SUBSCRIPTION_REASON_MIN_LENGTH}
      confirmLabel={t('ui.subscriptions.activate')}
      cancelLabel={t('common.cancel')}
      successMessage={t('subscriptions.activate.success')}
      onConfirm={({ reason }, csrfToken) =>
        activateSubscriptionAction({ subscriptionId, reason, csrfToken })
      }
    />
  );
}
