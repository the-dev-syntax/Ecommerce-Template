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
  const recorded: number[] = []
  let locked = false
  let storageError = false
  let starts = 0
  let reads = 0
  let unavailable = false
  stub('../lib/maintenance/runs', {
    maintenanceHealth: async () => {
      reads++
      if (unavailable) throw new Error('test outage')
      return []
    },
    beginRun: async () => {
      starts++
      if (storageError) throw new Error('storage unavailable')
      return locked ? null : 'run-id'
    },
    finishRun: async (_job: string, id: string, status: number) => {
      assert.equal(id, 'run-id')
      recorded.push(status)
    },
  })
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
  let queue = 'complete'
  stub('../lib/zatca/service', { processZatcaQueue: async () => {
    calls++
    if (queue === 'throw') throw new Error('sensitive details')
    return queue
  } })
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
  let session: unknown = null
  stub('server-only', {})
  stub('../auth', { auth: async () => session })
  const monitor = await import('../app/api/admin/maintenance/route')
  for (session of [null, { user: { role: 'user', twoFactorEnabled: true } }, { user: { role: 'admin' } }]) {
    assert.equal((await monitor.GET()).status, 403)
  }
  assert.equal(reads, 0)
  session = { user: { role: 'admin', twoFactorEnabled: true } }
  const overview = await monitor.GET()
  assert.equal(overview.status, 200)
  assert.equal(overview.headers.get('cache-control'), 'private, no-store')
  unavailable = true
  assert.equal((await monitor.GET()).status, 503)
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
    const success = await route.GET(request('GET'))
    assert.equal(success.status, 200)
    assert.ok(success.headers.get('X-Maintenance-Job'))
    assert.equal(calls, before + 1)
  }
  const readiness = await import('../app/api/cron/readiness/route')
  assert.equal(readiness.GET(request('GET')).status, 204)
  assert.equal(readiness.GET(request('GET', 'bad')).status, 401)
  assert.equal(calls, 4)
  assert.equal(starts, 4)
  assert.deepEqual(recorded, [200, 200, 200, 200])
  locked = true
  assert.equal((await payment.GET(request('GET'))).status, 409)
  locked = false
  storageError = true
  assert.equal((await payment.GET(request('GET'))).status, 503)
  storageError = false
  assert.equal(calls, 4)
  for (queue of ['failed', 'busy', 'unconfigured', 'throw']) {
    const response = await routes[2].GET(request('GET'))
    assert.equal(response.status, 503)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal((await response.text()).includes('sensitive details'), false)
    assert.equal(recorded.at(-1), 503)
  }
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
