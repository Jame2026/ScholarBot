'use client';

import { ConfirmReasonDialog } from '@/components/ConfirmReasonDialog';
import { useTranslate } from '@/components/LocaleProvider';
import { refundOrderAction } from '@/features/orders/actions/refundOrderAction';
import { REFUND_REASON_MIN_LENGTH } from '@/features/orders/schemas/refundSchemas';
import { formatAmount, type Currency } from '@/lib/money';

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
        hint: t('orders.refund.amountHint', { max: formatAmount(remainingMinor, currency) }),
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
