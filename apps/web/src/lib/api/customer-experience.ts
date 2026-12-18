import { apiRequest } from '@/services/api-client';

const apiClient = {
  async get<T>(path: string): Promise<T> {
    const res = await apiRequest<T>(path, { method: 'GET' });
    return res.data as T;
  },
  async post<T>(path: string, body: unknown): Promise<T> {
    const res = await apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body) });
    return res.data as T;
  },
  async put<T>(path: string, body: unknown): Promise<T> {
    const res = await apiRequest<T>(path, { method: 'PUT', body: JSON.stringify(body) });
    return res.data as T;
  },
  async patch<T>(path: string, body: unknown): Promise<T> {
    const res = await apiRequest<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
    return res.data as T;
  },
};

export interface CustomerProfileDTO {
  user_id: string;
  email: string;
  display_name: string;
  first_name?: string | null;
  last_name?: string | null;
  phone_number?: string | null;
  preferred_channel: string;
  dietary_preferences: string[];
  allergens: string[];
  default_language: string;
  default_currency: string;
}

export interface MerchantCustomerSummary {
  user_id: string;
  display_name: string;
  email: string | null;
  order_count: number;
  total_spend_minor: number;
  last_order_at: string | null;
  loyalty_points: number;
  loyalty_tier: string;
}

export interface MerchantReviewDTO {
  id: string;
  user_id: string;
  rating: number;
  title: string | null;
  comment: string | null;
  is_verified_purchase: boolean;
  moderation_status: string;
  staff_reply: string | null;
  created_at: string;
}

export interface LoyaltyProgramDTO {
  id: string;
  name: string;
  is_active: boolean;
  points_per_currency_unit: string;
  currency_unit_minor: number;
  redemption_value_minor_per_point: number;
  min_redeem_points: number;
}

export interface PromotionDTO {
  id: string;
  code: string;
  title: string;
  discount_type: string;
  discount_value: number;
  min_order_minor: number;
  current_uses: number;
  max_total_uses: number | null;
  is_active: boolean;
}

export interface SupportTicketDTO {
  id: string;
  ticket_number: string;
  restaurant_id: string;
  category: string;
  priority: string;
  status: string;
  subject: string;
  created_at: string;
}

export interface SupportTicketMessageDTO {
  id: string;
  sender_role: string;
  body: string;
  is_internal_note: boolean;
  created_at: string;
}

export const customerExperienceApi = {
  getProfile: () => apiClient.get<CustomerProfileDTO>('/customer/profile'),
  updateProfile: (payload: Record<string, unknown>) =>
    apiClient.put<CustomerProfileDTO>('/customer/profile', payload),
  listOrders: () => apiClient.get<Array<Record<string, unknown>>>('/customer/orders'),
  claimGuestOrder: (tracking_token: string) =>
    apiClient.post<{ order_id: string; order_number: string }>('/customer/orders/claim-guest', {
      tracking_token,
    }),
  reorder: (orderId: string) =>
    apiClient.post<{ cart_id: string }>(`/customer/orders/${orderId}/reorder`, {}),
  listFavorites: () => apiClient.get<Array<Record<string, unknown>>>('/customer/favorites'),
  getLoyalty: () => apiClient.get<Array<Record<string, unknown>>>('/customer/loyalty'),
  listMyReviews: () => apiClient.get<Array<Record<string, unknown>>>('/customer/reviews'),
  submitReview: (payload: {
    restaurant_id: string;
    order_id?: string;
    rating: number;
    title?: string;
    comment?: string;
  }) =>
    apiClient.post<{
      id: string;
      rating: number;
      is_verified_purchase: boolean;
      moderation_status: string;
    }>('/customer/reviews', payload),
  listMyTickets: () => apiClient.get<SupportTicketDTO[]>('/customer/support/tickets'),
  createTicket: (payload: {
    restaurant_id: string;
    subject: string;
    body: string;
    category?: string;
  }) => apiClient.post<SupportTicketDTO>('/customer/support/tickets', payload),
  listMyTicketMessages: (ticketId: string) =>
    apiClient.get<SupportTicketMessageDTO[]>(`/customer/support/tickets/${ticketId}/messages`),
  postMyTicketMessage: (ticketId: string, body: string) =>
    apiClient.post<SupportTicketMessageDTO>(`/customer/support/tickets/${ticketId}/messages`, {
      body,
    }),

  // Merchant engagement APIs
  listMerchantCustomers: (restaurantId: string) =>
    apiClient.get<MerchantCustomerSummary[]>(`/engagement/restaurants/${restaurantId}/customers`),
  listMerchantReviews: (restaurantId: string) =>
    apiClient.get<MerchantReviewDTO[]>(`/engagement/restaurants/${restaurantId}/reviews`),
  moderateReview: (reviewId: string, moderation_status: string) =>
    apiClient.patch(`/engagement/reviews/${reviewId}/moderate`, { moderation_status }),
  replyToReview: (reviewId: string, reply: string) =>
    apiClient.post(`/engagement/reviews/${reviewId}/reply`, { reply }),
  getLoyaltyProgram: (restaurantId: string) =>
    apiClient.get<LoyaltyProgramDTO>(`/engagement/restaurants/${restaurantId}/loyalty/program`),
  updateLoyaltyProgram: (restaurantId: string, payload: Record<string, unknown>) =>
    apiClient.put<LoyaltyProgramDTO>(
      `/engagement/restaurants/${restaurantId}/loyalty/program`,
      payload,
    ),
  listPromotions: (restaurantId: string) =>
    apiClient.get<PromotionDTO[]>(`/engagement/restaurants/${restaurantId}/promotions`),
  createPromotion: (restaurantId: string, payload: Record<string, unknown>) =>
    apiClient.post<PromotionDTO>(`/engagement/restaurants/${restaurantId}/promotions`, payload),
  updatePromotion: (promotionId: string, payload: Record<string, unknown>) =>
    apiClient.patch<PromotionDTO>(`/engagement/promotions/${promotionId}`, payload),
  listMerchantTickets: (restaurantId: string) =>
    apiClient.get<SupportTicketDTO[]>(`/engagement/restaurants/${restaurantId}/support/tickets`),
  updateTicketStatus: (ticketId: string, status: string) =>
    apiClient.patch(`/engagement/support/tickets/${ticketId}`, { status }),
  listMerchantTicketMessages: (ticketId: string) =>
    apiClient.get<SupportTicketMessageDTO[]>(`/engagement/support/tickets/${ticketId}/messages`),
  postMerchantTicketMessage: (ticketId: string, body: string, is_internal_note = false) =>
    apiClient.post<SupportTicketMessageDTO>(`/engagement/support/tickets/${ticketId}/messages`, {
      body,
      is_internal_note,
    }),
  getEngagementSummary: (restaurantId: string) =>
    apiClient.get<Record<string, unknown>>(`/engagement/restaurants/${restaurantId}/analytics`),
};
