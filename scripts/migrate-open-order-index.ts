import { loadEnvConfig } from '@next/env'
import { cwd } from 'process'

import { connectToDatabase } from '../lib/db'
import Order from '../lib/db/models/order.model'
import { COD_RESERVATION_TTL_MS } from '../lib/orders/stock-reservations'

loadEnvConfig(cwd())

async function main() {
  await connectToDatabase(process.env.MONGODB_URI)

  // 1. Close duplicate open orders for the same customer+cart fingerprint.
  const duplicates = await Order.aggregate<{
    _id: { user: string; cartFingerprint: string }
    ids: string[]
    count: number
  }>([
    {
      $match: {
        status: 'pending_payment',
        isCancelled: { $ne: true },
        cartFingerprint: { $type: 'string' },
      },
    },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: { user: '$user', cartFingerprint: '$cartFingerprint' },
        ids: { $push: '$_id' },
        count: { $sum: 1 },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ])

  let cancelledDuplicates = 0
  for (const duplicate of duplicates) {
    // Keep the newest order; cancel older duplicates so the unique partial
    // index can be created safely.
    const staleIds = duplicate.ids.slice(1)
    if (staleIds.length === 0) continue
    const result = await Order.updateMany(
      { _id: { $in: staleIds }, isPaid: { $ne: true } },
      {
        $set: {
          status: 'cancelled',
          isCancelled: true,
          cancelledAt: new Date(),
          cancelReason: 'Duplicate open checkout cleaned up before index migration',
        },
      }
    )
    cancelledDuplicates += result.modifiedCount
  }

  // 2. Close abandoned pending orders older than the COD reservation window.
  const staleBefore = new Date(Date.now() - COD_RESERVATION_TTL_MS)
  const stale = await Order.updateMany(
    {
      status: 'pending_payment',
      isPaid: { $ne: true },
      createdAt: { $lt: staleBefore },
    },
    {
      $set: {
        status: 'cancelled',
        isCancelled: true,
        cancelledAt: new Date(),
        cancelReason: 'Payment window expired (pre-index cleanup)',
      },
    }
  )

  // 3. Create/synchronize the declared indexes, including the partial unique
  // open_order_cart_unique index.
  await Order.syncIndexes()

  console.log(
    `Open-order index ready. Cancelled ${cancelledDuplicates} duplicate(s) and ${stale.modifiedCount} stale pending order(s).`
  )
}

main().catch((error) => {
  console.error(
    'Open-order index migration failed:',
    error instanceof Error ? error.message : 'Unknown error'
  )
  process.exitCode = 1
})
