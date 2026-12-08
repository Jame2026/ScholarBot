'use client';

import { ConfirmReasonDialog } from '@admin/shared/components/confirm-reason-dialog';
import { useLocale, useTranslate } from '@admin/i18n/locale-provider';
import { refundOrderAction } from '@admin/features/orders-payments/actions/refund-order-action';
import { REFUND_REASON_MIN_LENGTH } from '@admin/features/orders-payments/schemas/refund-schemas';
import { formatAmountMinor } from '@admin/shared/lib/format';
import type { Currency } from '@admin/shared/lib/money';

export interface RefundOrderDialogProps {
  orderId: string;
  currency: Currency;
  /** Remaining refundable amount in minor units (order total − prior refunds). */
  remainingMinor: number;
  disabled?: boolean;
}

/**
 * Refund confirmation.
 *
 * Requires a reason (min 10 chars) and an amount in major units that is converted
 * to integer minor units. The Server Action re-reads the order and re-checks the
 * bound against the backend's own numbers, so a tampered amount is rejected there.
 */
export function RefundOrderDialog({
  orderId,
  currency,
  remainingMinor,
  disabled,
}: RefundOrderDialogProps) {
  const t = useTranslate();
  const locale = useLocale();

  return (
    <ConfirmReasonDialog
      triggerLabel={t('orders.refund.action')}
      triggerVariant="danger"
      title={t('orders.refund.title')}
      description={t('orders.refund.description')}
      reasonLabel={t('common.reason')}
      minLength={REFUND_REASON_MIN_LENGTH}
      confirmLabel={t('orders.refund.confirmLabel')}
      cancelLabel={t('common.cancel')}
      successMessage={t('orders.refund.success')}
      disabled={disabled}
      amount={{
        label: t('orders.refund.amountLabel', { currency }),
        hint: t('orders.refund.amountHint', { max: formatAmountMinor(remainingMinor, currency, locale) }),
        currency,
        maxMinor: remainingMinor,
        defaultMinor: remainingMinor,
      }}
      onConfirm={({ reason, amountMinor }, csrfToken) =>
        refundOrderAction({ orderId, amountMinor, reason, csrfToken })
      }
    />
  );
}
