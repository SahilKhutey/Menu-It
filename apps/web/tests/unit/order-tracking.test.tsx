import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import OrderTrackingPage from '@/app/(public)/orders/[orderId]/page';
import { orderingApi } from '@/services/ordering-api';

vi.mock('next/navigation', () => ({
  useParams: () => ({ orderId: 'order-123' }),
  useSearchParams: () => new URLSearchParams('token=track-abc'),
  usePathname: () => '/orders/order-123',
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('OrderTrackingPage polling lifecycle', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('fetches once immediately and polls every 5s without looping on state updates', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const getTrackingSpy = vi.spyOn(orderingApi, 'getTracking').mockResolvedValue({
      data: {
        order_id: 'order-123',
        order_number: 'ORD-1001',
        order_type: 'DINE_IN',
        order_status: 'PREPARING',
        fulfillment_status: 'IN_PREPARATION',
        payment_status: 'PENDING',
        restaurant_name: 'Spice Garden',
        branch_name: 'Indiranagar',
        customer_name: 'Asha',
        customer_notes: null,
        subtotal_minor: 25000,
        discount_minor: 0,
        tax_minor: 1250,
        grand_total_minor: 26250,
        currency_code: 'INR',
        submitted_at: '2026-12-18T08:00:00Z',
        items: [],
        timeline: [{ status: 'SUBMITTED', occurred_at: '2026-12-18T08:00:00Z' }],
      },
    });

    await act(async () => {
      render(<OrderTrackingPage />);
    });

    await waitFor(() => {
      expect(screen.getByText('Order ORD-1001')).toBeTruthy();
    });
    expect(getTrackingSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(getTrackingSpy).toHaveBeenCalledTimes(2);
  });

  it('stops polling once order reaches a terminal status', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const getTrackingSpy = vi.spyOn(orderingApi, 'getTracking').mockResolvedValue({
      data: {
        order_id: 'order-123',
        order_number: 'ORD-1002',
        order_type: 'PICKUP',
        order_status: 'COMPLETED',
        fulfillment_status: 'COMPLETED',
        payment_status: 'PAID',
        restaurant_name: 'Spice Garden',
        branch_name: null,
        customer_name: 'Rohan',
        customer_notes: null,
        subtotal_minor: 15000,
        discount_minor: 0,
        tax_minor: 0,
        grand_total_minor: 15000,
        currency_code: 'INR',
        submitted_at: '2026-12-18T08:00:00Z',
        items: [],
        timeline: [{ status: 'COMPLETED', occurred_at: '2026-12-18T08:20:00Z' }],
      },
    });

    await act(async () => {
      render(<OrderTrackingPage />);
    });

    await waitFor(() => {
      expect(screen.getByText('Order ORD-1002')).toBeTruthy();
    });
    expect(getTrackingSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(getTrackingSpy).toHaveBeenCalledTimes(1);
  });
});
