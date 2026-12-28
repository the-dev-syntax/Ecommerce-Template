import mongoose from 'mongoose'
import Order, { type OrderWithUser } from '../db/models/order.model'
import type { ShipmentResult } from '../shipping/types'
import { dispatchBlockReason, hasActiveShipment } from './status'

type Actor = { id?: string; email?: string | null }

// Keep email and carrier calls outside the transaction. Concurrent edits retry
// against the latest status instead of replacing the winning tracking number.
export async function recordShipment(
  orderId: string,
  shipment: ShipmentResult,
  actor?: Actor
) {
  return mongoose.connection.transaction(async (session) => {
    const order = await Order.findById(orderId).session(session).populate<{
      user: OrderWithUser['user']
    }>('user', '_id name email')
    if (!order) throw new Error('Order not found')
    assertReady(order)
    if (order.isDelivered) throw new Error('Order is already delivered')
    if (order.isPickup)
      throw new Error('Pickup orders do not require a shipment')
    if (hasActiveShipment(order))
      throw new Error('Order already has a shipment')

    const at = new Date()
    order.status = 'shipped'
    order.statusHistory = [
      ...(order.statusHistory ?? []),
      {
        status: 'shipped',
        at,
        note: 'Tracking ' + shipment.trackingNumber,
        actorId: actor?.id,
        actorEmail: actor?.email ?? '',
      },
    ]
    order.shipment = { ...shipment, shippedAt: at }
    await order.save({ session })
    return order
  })
}

function assertReady(order: OrderWithUser) {
  const reason = dispatchBlockReason(order)
  if (reason) throw new Error(reason)
}

export async function recordDelivery(orderId: string, actor?: Actor) {
  return mongoose.connection.transaction(async (session) => {
    const order = await Order.findById(orderId).session(session).populate<{
      user: OrderWithUser['user']
    }>('user', '_id name email')
    if (!order) throw new Error('Order not found')
    assertReady(order)
    if (order.isDelivered) return null
    if (!order.isPickup && !hasActiveShipment(order))
      throw new Error('Mark the order as shipped before delivery')
    const at = new Date()
    order.isDelivered = true
    order.deliveredAt = at
    order.status = 'delivered'
    order.statusHistory = [
      ...(order.statusHistory ?? []),
      {
        status: 'delivered',
        at,
        note: 'Delivered',
        actorId: actor?.id,
        actorEmail: actor?.email ?? '',
      },
    ]
    if (!order.isPickup && order.shipment) {
      order.shipment.deliveredAt = at
      order.shipment.status = 'delivered'
    }
    await order.save({ session })
    return order
  })
}
