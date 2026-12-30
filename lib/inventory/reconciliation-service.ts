import { isValidObjectId } from 'mongoose'

import { connectToDatabase } from '@/lib/db'
import InventoryAdjustment from '@/lib/db/models/inventory-adjustment.model'
import Order from '@/lib/db/models/order.model'
import Product from '@/lib/db/models/product.model'
import StockReservation from '@/lib/db/models/stock-reservation.model'

import {
  buildInventoryReconciliation,
  type InventoryReconciliationReport,
} from './reconciliation'

/**
 * Load live stock, active reservations, order sales and the inventory ledger,
 * then build the reconciliation report. Read-only: never mutates inventory.
 */
export async function reconcileInventory(options: {
  now?: Date
} = {}): Promise<InventoryReconciliationReport> {
  await connectToDatabase()

  const [products, reservations, adjustments] = await Promise.all([
    Product.find(
      {},
      {
        name: 1,
        slug: 1,
        countInStock: 1,
        numSales: 1,
        'variants.id': 1,
        'variants.sku': 1,
        'variants.size': 1,
        'variants.color': 1,
        'variants.countInStock': 1,
      }
    )
      .sort({ name: 1, slug: 1 })
      .lean(),
    StockReservation.find(
      { status: { $in: ['held', 'committed'] } },
      { orderId: 1, status: 1, expiresAt: 1, items: 1 }
    )
      .sort({ createdAt: 1 })
      .lean(),
    InventoryAdjustment.find(
      {},
      {
        product: 1,
        variantId: 1,
        previousStock: 1,
        newStock: 1,
        quantityChange: 1,
        createdAt: 1,
      }
    )
      .sort({ createdAt: 1 })
      .lean(),
  ])

  const reservationOrderIds = Array.from(
    new Set(
      reservations
        .map((reservation) => String(reservation.orderId))
        .filter((orderId) => isValidObjectId(orderId))
    )
  )

  const orders = await Order.find(
    {
      $or: [
        { isPaid: true },
        { status: 'pending_payment' },
        ...(reservationOrderIds.length
          ? [{ _id: { $in: reservationOrderIds } }]
          : []),
      ],
    },
    {
      status: 1,
      isPaid: 1,
      isCancelled: 1,
      'items.product': 1,
      'items.variantId': 1,
      'items.quantity': 1,
      'items.restockedQuantity': 1,
    }
  ).lean()

  return buildInventoryReconciliation({
    now: options.now,
    products: products.map((product) => ({
      _id: String(product._id),
      name: product.name,
      slug: product.slug,
      countInStock: product.countInStock,
      numSales: product.numSales ?? 0,
      variants: (product.variants ?? []).map((variant) => ({
        id: variant.id,
        sku: variant.sku,
        size: variant.size,
        color: variant.color,
        countInStock: variant.countInStock,
      })),
    })),
    reservations: reservations.map((reservation) => ({
      orderId: String(reservation.orderId),
      status: reservation.status,
      expiresAt: reservation.expiresAt,
      items: (reservation.items ?? []).map((item) => ({
        product: String(item.product),
        variantId: item.variantId ?? '',
        quantity: item.quantity,
      })),
    })),
    orders: orders.map((order) => ({
      _id: String(order._id),
      status: order.status,
      isPaid: order.isPaid,
      isCancelled: order.isCancelled,
      items: (order.items ?? []).map((item) => ({
        product: String(item.product),
        variantId: item.variantId ?? '',
        quantity: item.quantity,
        restockedQuantity: item.restockedQuantity ?? 0,
      })),
    })),
    adjustments: adjustments.map((adjustment) => ({
      product: String(adjustment.product),
      variantId: adjustment.variantId ?? '',
      previousStock: adjustment.previousStock,
      newStock: adjustment.newStock,
      quantityChange: adjustment.quantityChange,
      createdAt: adjustment.createdAt,
    })),
  })
}
