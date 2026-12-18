import { apiConfig } from '@/config/api.config';

export interface CartItemViewDTO {
  id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  special_instructions?: string | null;
  final_unit_price_minor: number;
  line_subtotal_minor: number;
  tax_amount_minor: number;
  line_total_minor: number;
}

export interface CartSummaryDTO {
  id: string;
  branch_id: string;
  cart_status: string;
  currency_code: string;
  items: CartItemViewDTO[];
  totals: {
    subtotal_minor: number;
    discount_minor: number;
    tax_minor: number;
    grand_total_minor: number;
  };
}

export interface OrderDTO {
  id: string;
  branch_id: string;
  order_number: string;
  order_type: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
  order_status: string;
  payment_status: string;
  fulfillment_status: string;
  currency_code: string;
  subtotal_minor: number;
  tax_minor: number;
  grand_total_minor: number;
  table_id?: string | null;
  customer_name?: string | null;
  customer_notes?: string | null;
  submitted_at: string;
  version: number;
}

export interface OrderDetailDTO extends OrderDTO {
  customer_phone?: string | null;
  customer_email?: string | null;
  table_code?: string | null;
  items: Array<{
    id: string;
    product_name: string;
    quantity: number;
    final_unit_price_minor: number;
    line_subtotal_minor: number;
    tax_amount_minor: number;
    notes?: string | null;
    customizations: Array<{
      id: string;
      customization_type: string;
      option_name: string;
      quantity: number;
      total_price_minor: number;
    }>;
  }>;
  delivery_address?: {
    recipient_name: string;
    recipient_phone: string;
    address_line_1: string;
    address_line_2?: string | null;
    locality?: string | null;
    city: string;
    postal_code?: string | null;
    country_code: string;
  } | null;
}

export interface OrderTrackingDTO {
  order_id: string;
  order_number: string;
  restaurant_name?: string | null;
  branch_name?: string | null;
  order_type: string;
  order_status: string;
  payment_status?: string | null;
  fulfillment_status: string;
  currency_code: string;
  subtotal_minor?: number;
  discount_minor?: number;
  tax_minor?: number;
  grand_total_minor: number;
  customer_name?: string | null;
  customer_notes?: string | null;
  submitted_at: string;
  timeline: Array<{ status: string; occurred_at: string }>;
  items?: Array<{
    id: string;
    product_name: string;
    quantity: number;
    line_subtotal_minor: number;
    notes?: string | null;
    customizations: Array<{
      option_name: string;
      customization_type: string;
      quantity: number;
    }>;
  }>;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<{ data: T }> {
  const res = await fetch(`${apiConfig.baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.detail || json?.error?.message || 'Ordering request failed');
  }
  return json as { data: T };
}

export const orderingApi = {
  createCart(branchId: string) {
    return fetchJson<{
      cart_id: string;
      branch_id: string;
      currency_code: string;
      guest_token: string | null;
    }>('/carts', {
      method: 'POST',
      body: JSON.stringify({ branch_id: branchId }),
    });
  },

  addCartItem(
    cartId: string,
    guestToken: string | null,
    payload: {
      product_id: string;
      quantity: number;
      variant_option_ids?: string[];
      addon_selections?: Array<{ addon_id: string; quantity: number }>;
      special_instructions?: string;
    },
  ) {
    return fetchJson<{ added_item_id: string; cart: CartSummaryDTO }>(`/carts/${cartId}/items`, {
      method: 'POST',
      headers: guestToken ? { 'X-Guest-Token': guestToken } : {},
      body: JSON.stringify(payload),
    });
  },

  updateCartItem(cartId: string, itemId: string, guestToken: string | null, quantity: number) {
    return fetchJson<CartSummaryDTO>(`/carts/${cartId}/items/${itemId}`, {
      method: 'PATCH',
      headers: guestToken ? { 'X-Guest-Token': guestToken } : {},
      body: JSON.stringify({ quantity }),
    });
  },

  removeCartItem(cartId: string, itemId: string, guestToken: string | null) {
    return fetchJson<CartSummaryDTO>(`/carts/${cartId}/items/${itemId}`, {
      method: 'DELETE',
      headers: guestToken ? { 'X-Guest-Token': guestToken } : {},
    });
  },

  submitCheckout(
    idempotencyKey: string,
    guestToken: string | null,
    payload: {
      cart_id: string;
      order_type: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
      customer_name?: string;
      customer_phone?: string;
      customer_notes?: string;
      table_id?: string | null;
      dining_session_id?: string | null;
      promotion_code?: string | null;
      delivery_address?: {
        recipient_name: string;
        recipient_phone: string;
        address_line_1: string;
        address_line_2?: string | null;
        city: string;
        postal_code?: string | null;
        country_code?: string;
      } | null;
    },
  ) {
    return fetchJson<{
      order_id: string;
      order_number: string;
      tracking_token: string;
      grand_total_minor: number;
      currency_code: string;
    }>('/checkout/submit', {
      method: 'POST',
      headers: {
        'Idempotency-Key': idempotencyKey,
        ...(guestToken ? { 'X-Guest-Token': guestToken } : {}),
      },
      body: JSON.stringify(payload),
    });
  },

  getTracking(orderId: string, token: string) {
    return fetchJson<OrderTrackingDTO>(
      `/orders/${orderId}/tracking?token=${encodeURIComponent(token)}`,
    );
  },

  listRestaurantOrders(accessToken: string, organizationId: string, branchId: string) {
    return fetchJson<OrderDTO[]>(`/restaurant/orders?branch_id=${encodeURIComponent(branchId)}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Organization-Id': organizationId,
      },
    });
  },

  getRestaurantOrderDetail(accessToken: string, organizationId: string, orderId: string) {
    return fetchJson<OrderDetailDTO>(`/restaurant/orders/${orderId}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Organization-Id': organizationId,
      },
    });
  },

  transitionOrder(
    accessToken: string,
    organizationId: string,
    orderId: string,
    action:
      'accept' | 'reject' | 'prepare' | 'ready' | 'serve' | 'dispatch' | 'complete' | 'cancel',
    expectedVersion: number,
    reason?: string,
  ) {
    return fetchJson<OrderDTO>(`/restaurant/orders/${orderId}/${action}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Organization-Id': organizationId,
      },
      body: JSON.stringify({ expected_version: expectedVersion, reason: reason ?? null }),
    });
  },
};
