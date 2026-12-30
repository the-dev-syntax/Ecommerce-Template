import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  buildInventoryReconciliation,
  type ReconciliationProduct,
} from '../lib/inventory/reconciliation'

const now = new Date('2026-12-30T00:00:00.000Z')
const future = new Date(now.getTime() + 60 * 60 * 1000)
const past = new Date(now.getTime() - 60 * 60 * 1000)

function product(
  overrides: Partial<ReconciliationProduct> = {}
): ReconciliationProduct {
  return {
    _id: 'p1',
    name: 'Test soap',
    slug: 'test-soap',
    countInStock: 5,
    numSales: 0,
    variants: [
      {
        id: 'v1',
        sku: 'SOAP-1',
        size: '',
        color: '',
        countInStock: 5,
      },
    ],
    ...overrides,
  }
}

test('reconciliation reports stock, reservations and paid sales without drift', () => {
  const report = buildInventoryReconciliation({
    now,
    products: [
      product({
        countInStock: 3,
        numSales: 3,
        variants: [
          {
            id: 'v1',
            sku: 'SOAP-1',
            size: '',
            color: '',
            countInStock: 3,
          },
        ],
      }),
    ],
    reservations: [
      {
        orderId: 'o1',
        status: 'held',
        expiresAt: future,
        items: [{ product: 'p1', variantId: 'v1', quantity: 2 }],
      },
    ],
    orders: [
      {
        _id: 'o1',
        status: 'pending_payment',
        isPaid: false,
        isCancelled: false,
        items: [{ product: 'p1', variantId: 'v1', quantity: 2 }],
      },
      {
        _id: 'o2',
        status: 'delivered',
        isPaid: true,
        isCancelled: false,
        items: [
          {
            product: 'p1',
            variantId: 'v1',
            quantity: 5,
            restockedQuantity: 2,
          },
        ],
      },
      {
        _id: 'o3',
        status: 'cancelled',
        isPaid: true,
        isCancelled: true,
        items: [{ product: 'p1', variantId: 'v1', quantity: 4 }],
      },
    ],
    adjustments: [
      {
        product: 'p1',
        variantId: 'v1',
        previousStock: 10,
        newStock: 3,
        quantityChange: -7,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
      },
    ],
  })

  assert.equal(report.healthy, true)
  assert.deepEqual(report.issues, [])
  assert.deepEqual(report.summary, {
    products: 1,
    variants: 1,
    stock: 3,
    reserved: 2,
    sold: 3,
    recordedSales: 3,
    issues: 0,
  })
  assert.deepEqual(report.rows[0], {
    key: 'p1:v1',
    productId: 'p1',
    productName: 'Test soap',
    slug: 'test-soap',
    variantId: 'v1',
    sku: 'SOAP-1',
    variantLabel: 'SOAP-1',
    stock: 3,
    reserved: 2,
    sold: 3,
    expectedStock: 3,
    drift: 0,
    healthy: true,
  })
})

test('reconciliation detects stock total, sales and ledger drift', () => {
  const report = buildInventoryReconciliation({
    now,
    products: [
      product({
        countInStock: 99,
        numSales: 1,
        variants: [
          {
            id: 'v1',
            sku: 'SOAP-1',
            size: '',
            color: '',
            countInStock: 5,
          },
        ],
      }),
    ],
    orders: [
      {
        _id: 'o1',
        status: 'paid',
        isPaid: true,
        isCancelled: false,
        items: [{ product: 'p1', variantId: 'v1', quantity: 3 }],
      },
    ],
    adjustments: [
      {
        product: 'p1',
        variantId: 'v1',
        previousStock: 10,
        newStock: 6,
        quantityChange: -4,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
      },
    ],
  })

  assert.equal(report.healthy, false)
  assert.deepEqual(
    report.issues.map((issue) => issue.code).sort(),
    ['ledger_mismatch', 'sales_mismatch', 'stock_total_mismatch']
  )
  const ledger = report.issues.find((issue) => issue.code === 'ledger_mismatch')
  assert.equal(ledger?.expected, 6)
  assert.equal(ledger?.actual, 5)
  assert.equal(report.rows[0].expectedStock, 6)
  assert.equal(report.rows[0].drift, -1)
  assert.equal(report.rows[0].healthy, false)
})

test('reconciliation detects reservation drift against orders', () => {
  const report = buildInventoryReconciliation({
    now,
    products: [product({ countInStock: 5, numSales: 1 })],
    reservations: [
      {
        orderId: 'missing',
        status: 'held',
        expiresAt: future,
        items: [{ product: 'p1', variantId: 'v1', quantity: 1 }],
      },
      {
        orderId: 'paid-hold',
        status: 'held',
        expiresAt: future,
        items: [{ product: 'p1', variantId: 'v1', quantity: 1 }],
      },
      {
        orderId: 'expired-hold',
        status: 'held',
        expiresAt: past,
        items: [{ product: 'p1', variantId: 'v1', quantity: 3 }],
      },
      {
        orderId: 'wrong-quantity',
        status: 'held',
        expiresAt: future,
        items: [{ product: 'p1', variantId: 'v1', quantity: 1 }],
      },
    ],
    orders: [
      {
        _id: 'paid-hold',
        status: 'paid',
        isPaid: true,
        isCancelled: false,
        items: [{ product: 'p1', variantId: 'v1', quantity: 1 }],
      },
      {
        _id: 'expired-hold',
        status: 'pending_payment',
        isPaid: false,
        isCancelled: false,
        items: [{ product: 'p1', variantId: 'v1', quantity: 3 }],
      },
      {
        _id: 'wrong-quantity',
        status: 'pending_payment',
        isPaid: false,
        isCancelled: false,
        items: [{ product: 'p1', variantId: 'v1', quantity: 2 }],
      },
      {
        _id: 'no-hold',
        status: 'pending_payment',
        isPaid: false,
        isCancelled: false,
        items: [{ product: 'p1', variantId: 'v1', quantity: 1 }],
      },
    ],
  })

  const codes = report.issues.map((issue) => issue.code)
  for (const expected of [
    'reservation_missing_order',
    'reservation_state_mismatch',
    'expired_reservation',
    'reservation_quantity_mismatch',
    'missing_reservation',
  ]) {
    assert.ok(codes.includes(expected as never), `expected ${expected}`)
  }
  const quantity = report.issues.find(
    (issue) => issue.code === 'reservation_quantity_mismatch'
  )
  assert.equal(quantity?.expected, 2)
  assert.equal(quantity?.actual, 1)
  assert.equal(report.rows[0].reserved, 6)
})

test('reconciliation flags missing products, unknown variants and negative stock', () => {
  const report = buildInventoryReconciliation({
    now,
    products: [
      product({
        countInStock: -1,
        numSales: 1,
        variants: [
          {
            id: 'v1',
            sku: 'SOAP-1',
            size: '',
            color: '',
            countInStock: -1,
          },
        ],
      }),
    ],
    orders: [
      {
        _id: 'o1',
        status: 'paid',
        isPaid: true,
        isCancelled: false,
        items: [
          { product: 'p1', variantId: 'unknown', quantity: 1 },
          { product: 'missing-product', variantId: '', quantity: 2 },
        ],
      },
    ],
  })

  const codes = report.issues.map((issue) => issue.code)
  assert.ok(codes.includes('unknown_variant'))
  assert.ok(codes.includes('missing_product'))
  assert.ok(codes.includes('negative_stock'))
})
