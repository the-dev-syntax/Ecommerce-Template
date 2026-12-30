import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server'

test('maintenance authentication, read-only checks and failure reporting', async (t) => {
  const previousSecret = process.env.CRON_SECRET
  t.after(() => {
    if (previousSecret === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = previousSecret
  })
  let calls = 0
  let recoveries: { outcome: string }[] = []
  let paypalError = false
  const run = async () => {
    calls++
    return []
  }
  function stub(path: string, exports: Record<string, unknown>) {
    const id = require.resolve(path)
    const previous = require.cache[id]
    require.cache[id] = { loaded: true, exports } as NodeModule
    t.after(() => {
      if (previous) require.cache[id] = previous
      else delete require.cache[id]
    })
  }
  stub('../lib/orders/payment-recovery', { retryPendingPaymentRecoveries: async () => { calls++; return recoveries } })
  stub('../lib/orders/paypal-reconciliation', {
    reconcilePayPalPayments: async () =>
      paypalError
        ? [
            {
              outcome: 'error',
              orderId: 'test',
              message: 'provider unavailable',
            },
          ]
        : [],
  })
  stub('../lib/orders/stock-reservations', { releaseExpiredReservations: run })
  stub('../lib/zatca/service', { processZatcaQueue: run })
  let inventoryHealthy = true
  stub('../lib/inventory/reconciliation-service', {
    reconcileInventory: async () => {
      calls++
      return {
        healthy: inventoryHealthy,
        summary: { issues: inventoryHealthy ? 0 : 1 },
        issues: inventoryHealthy
          ? []
          : [
              {
                code: 'ledger_mismatch',
                productId: 'p1',
                productName: 'Soap',
                slug: 'soap',
                variantId: 'v1',
                sku: 'SOAP-1',
                variantLabel: 'SOAP-1',
              },
            ],
      }
    },
  })
  const payment = await import('../app/api/cron/payment-recovery/route')
  const routes = [
    payment,
    await import('../app/api/cron/stock-reservations/route'),
    await import('../app/api/cron/zatca/route'),
    await import('../app/api/cron/inventory-reconciliation/route'),
  ]
  const request = (method: string, token = 'local-job') =>
    new NextRequest('http://localhost/api/cron/test', {
      method,
      headers: { authorization: 'Bearer ' + token },
    })
  for (const route of routes) {
    const before = calls
    delete process.env.CRON_SECRET
    assert.equal((await route.GET(request('GET'))).status, 503)
    process.env.CRON_SECRET = 'local-job'
    assert.equal((await route.GET(request('GET', 'other'))).status, 401)
    assert.equal((await route.HEAD(request('HEAD', 'other'))).status, 401)
    assert.equal((await route.HEAD(request('HEAD'))).status, 204)
    assert.equal(calls, before)
    assert.equal((await route.GET(request('GET'))).status, 200)
    assert.equal(calls, before + 1)
  }
  const readiness = await import('../app/api/cron/readiness/route')
  assert.equal(readiness.GET(request('GET')).status, 204)
  assert.equal(readiness.GET(request('GET', 'bad')).status, 401)
  assert.equal(calls, 4)
  inventoryHealthy = false
  const inventoryDrift = await (
    await import('../app/api/cron/inventory-reconciliation/route')
  ).GET(request('GET'))
  assert.equal(inventoryDrift.status, 503)
  assert.equal((await inventoryDrift.json()).healthy, false)
  inventoryHealthy = true
  recoveries = [{ outcome: 'refunded' }, { outcome: 'already_refunded' }, { outcome: 'in_progress' }]
  assert.equal((await payment.GET(request('GET'))).status, 200)
  recoveries = [{ outcome: 'retry' }, { outcome: 'manual_review' }]
  const failure = await payment.GET(request('GET'))
  assert.equal(failure.status, 503)
  assert.equal((await failure.json()).failed, 2)
  paypalError = true
  assert.equal((await (await payment.GET(request('GET'))).json()).failed, 3)
  recoveries = []
  assert.equal((await payment.GET(request('GET'))).status, 503)
})
