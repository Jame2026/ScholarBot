import type { AdminOrder, AdminOrderDetail } from '@scholarbot/api-client';

import { ADMIN_CACHE_TAGS, requireServerApiClient } from '@/lib/api-server';
import { toApiListParams, type OrderListQuery } from '@/lib/filters';

/** Server-side order queries (read in Server Components via the BFF). */

export interface OrdersPage {
  orders: AdminOrder[];
  total: number;
  totalPages: number;
  page: number;
  perPage: number;
}

export async function listOrders(query: OrderListQuery): Promise<OrdersPage> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.orders]);
  const response = await client.admin.orders.list(toApiListParams(query));
  return {
    // The list endpoint returns `AdminOrder` (no payments/refunds embedded).
    // Refund maths only ever runs on the detail page, which holds
    // `AdminOrderDetail`; typing the list rows honestly prevents a runtime
    // `order.refunds is undefined` crash in the table.
    orders: response.data,
    total: response.meta.total,
    totalPages: Math.max(1, response.meta.total_pages),
    page: response.meta.page,
    perPage: response.meta.per_page,
  };
}

/** Returns `null` for a 404 so the route can call `notFound()`. */
export async function getOrder(orderId: string): Promise<AdminOrderDetail | null> {
  const { client } = await requireServerApiClient([ADMIN_CACHE_TAGS.orders]);
  try {
    return await client.admin.orders.get(orderId);
  } catch (error) {
    if (isNotFoundError(error)) {
      return null;
    }
    throw error;
  }
}

function isNotFoundError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const candidate = error as { status?: unknown; code?: unknown };
  return candidate.status === 404 || candidate.code === 'not_found';
}
