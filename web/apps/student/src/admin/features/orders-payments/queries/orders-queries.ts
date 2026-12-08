import type { AdminOrder, AdminOrderDetail } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@admin/server/api';
import { isNotFoundError } from '@admin/shared/lib/errors';
import { toApiListParams, type OrderListQuery } from '@admin/shared/lib/filters';

export interface OrdersPage {
  orders: AdminOrder[];
  total: number;
  totalPages: number;
}

export async function listOrders(query: OrderListQuery): Promise<OrdersPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.orders]);
  const response = await client.admin.orders.list(toApiListParams(query));
  return {
    orders: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
  };
}

/** Returns `null` for a 404; collections are normalised so callers can sum refunds. */
export async function getOrder(orderId: string): Promise<AdminOrderDetail | null> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.orders]);
  try {
    const order = await client.admin.orders.get(orderId);
    return { ...order, payments: order.payments ?? [], refunds: order.refunds ?? [] };
  } catch (error) {
    if (isNotFoundError(error)) {
      return null;
    }
    throw error;
  }
}
