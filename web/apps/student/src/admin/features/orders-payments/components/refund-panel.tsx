import Link from 'next/link';

import type { AdminOrderDetail } from '@scholarbot/api-client';

import type { AdminLocale, Translate } from '@admin/i18n/messages';
import { Panel } from '@admin/shared/components/panel';
import { StatusBadge } from '@admin/shared/components/status-badge';
import { ADMIN_ROUTES } from '@admin/shared/constants/routes';
import { formatAmountMinor } from '@admin/shared/lib/format';
import { isRefundable, refundableMinor } from '../types';
import { RefundOrderDialog } from './refund-order-dialog';

export interface RefundPanelProps {
  order: AdminOrderDetail | null;
  canRefund: boolean;
  t: Translate;
  locale: AdminLocale;
}

/** Side panel: the selected order's money trail and the refund action. */
export function RefundPanel({ order, canRefund, t, locale }: RefundPanelProps) {
  return (
    <Panel title={t('ui.orders.refundPanel')}>
      {!order ? (
        <p className="text-sm text-foreground-muted">{t('ui.orders.refundPick')}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <Link
              href={ADMIN_ROUTES.order(order.order_public_id)}
              className="admin-break-anywhere font-mono text-xs font-bold text-brand-600 hover:underline"
            >
              {order.order_public_id}
            </Link>
            <div className="flex items-center justify-between gap-3">
              <span className="font-display text-2xl font-bold text-foreground">
                {formatAmountMinor(order.amount_minor, order.currency, locale)}
              </span>
              <StatusBadge area="ui" status={order.status} />
            </div>
            {order.payments[0] ? (
              <span className="font-mono text-xs text-foreground-muted">
                {order.payments[0].provider.toUpperCase()} · {order.payments[0].provider_ref}
              </span>
            ) : null}
          </div>
          <dl className="flex items-center justify-between rounded-lg bg-surface-muted px-3 py-2 text-sm">
            <dt className="text-foreground-muted">{t('ui.orders.remaining')}</dt>
            <dd className="font-mono font-bold">{formatAmountMinor(refundableMinor(order), order.currency, locale)}</dd>
          </dl>
          {isRefundable(order) ? (
            canRefund ? (
              <RefundOrderDialog
                orderId={order.order_public_id}
                currency={order.currency}
                remainingMinor={refundableMinor(order)}
              />
            ) : (
              <p className="text-xs text-foreground-muted">{t('common.readOnlyRole')}</p>
            )
          ) : (
            <p className="text-xs text-foreground-muted">{t('ui.orders.refundOnlyPaid')}</p>
          )}
        </div>
      )}
    </Panel>
  );
}
