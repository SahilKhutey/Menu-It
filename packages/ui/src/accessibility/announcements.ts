export function formatCartAnnouncement(
  action: 'added' | 'removed' | 'updated',
  productName: string,
  quantity?: number,
): string {
  if (action === 'removed') {
    return `${productName} removed from cart.`;
  }
  if (action === 'updated' && typeof quantity === 'number') {
    return `Updated ${productName} quantity to ${quantity}.`;
  }
  return typeof quantity === 'number' && quantity > 1
    ? `Added ${quantity} of ${productName} to cart.`
    : `${productName} added to cart.`;
}

export function formatOrderStatusAnnouncement(orderRef: string, statusLabel: string): string {
  return `Order ${orderRef} status updated to ${statusLabel}.`;
}
