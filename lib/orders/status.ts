import type { IOrder } from '@/lib/db/models/order.model'

export const ORDER_STATUSES = [
  'pending_payment',
  'paid',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
  'returned',
  'refund_pending',
  'manual_review',
] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]

export function deriveOrderStatus(order: IOrder): OrderStatus {
  if (order.status) {
    if (order.status === 'pending_payment') {
      if (order.isCancelled) return 'cancelled'
      if (order.isPaid) return order.isDelivered ? 'delivered' : 'paid'
    }
    if (
      (order.status === 'paid' || order.status === 'shipped') &&
      order.isDelivered
    )
      return 'delivered'
    return order.status
  }
  if (order.isCancelled) return 'cancelled'
  if (order.isDelivered) return 'delivered'
  if (order.isPaid) return 'paid'
  return 'pending_payment'
}

/** True when the whole order has been refunded. */
export function isFullyRefunded(order: {
  status?: string | null
  refundedAmount?: number | null
  totalPrice?: number | null
}): boolean {
  if (order.status === 'refunded') return true
  const total = order.totalPrice ?? 0
  return (
    total > 0 &&
    Math.round((order.refundedAmount ?? 0) * 100) >= Math.round(total * 100)
  )
}

export function statusHistoryEntry(status: OrderStatus, note?: string) {
  return { status, at: new Date(), note }
}

type DispatchOrder = Pick<
  IOrder,
  | 'status'
  | 'isPaid'
  | 'isCancelled'
  | 'totalPrice'
  | 'refundedAmount'
  | 'recoveryRefundKey'
>

export function dispatchBlockReason(order: DispatchOrder) {
  if (order.isCancelled || order.status === 'cancelled')
    return 'Order is cancelled'
  if (!order.isPaid) return 'Order is not paid'
  if (isFullyRefunded(order) || order.status === 'returned')
    return 'Order was refunded or returned'
  if (
    order.recoveryRefundKey ||
    order.status === 'refund_pending' ||
    order.status === 'manual_review'
  )
    return 'Payment is in recovery'
  return null
}

export function hasActiveShipment(order: Pick<IOrder, 'shipment'>) {
  return Boolean(
    order.shipment?.trackingNumber && order.shipment.status !== 'cancelled'
  )
}
