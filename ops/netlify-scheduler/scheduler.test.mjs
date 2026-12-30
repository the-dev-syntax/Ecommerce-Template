import test from 'node:test'
import assert from 'node:assert/strict'
import { dispatch } from './dispatch.mjs'

globalThis.Netlify = { env: { get: key => key === 'CRON_SECRET' ? 'fake' : undefined } }
const minutes = new Set()
for (const [job, interval] of Object.entries({
  'payment-recovery': 10, 'stock-reservations': 10,
  zatca: 15, 'inventory-reconciliation': 60,
})) {
  test(job, async t => {
    const { default: run, config } = await import('./netlify/functions/' + job + '.mjs')
    assert.match(config.schedule, /^[0-9,]+( \*){4}$/)
    const times = config.schedule.split(' ')[0].split(',').map(Number)
    assert.equal(times.length, 60 / interval)
    for (const [i, minute] of times.entries()) {
      assert.ok(minute < 60 && !minutes.has(minute))
      minutes.add(minute)
      assert.equal(minute, times[0] + i * interval)
    }
    const request = t.mock.method(globalThis, 'fetch', async (url, options) => {
      assert.equal(url, 'https://www.hdhderma.com/api/cron/' + job)
      assert.equal(options.headers.Authorization, 'Bearer fake')
      assert.equal(options.redirect, 'error')
      assert.ok(options.signal instanceof AbortSignal)
      return new Response(null, { headers: { 'X-Maintenance-Job': job } })
    })
    assert.equal((await run()).status, 204)
    assert.equal(request.mock.callCount(), 1)
  })
}

test('build only probes readiness and rejects an invalid key', async t => {
  const request = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, 'https://www.hdhderma.com/api/cron/readiness')
    return new Response(null, { status: 204 })
  })
  await assert.rejects(dispatch('readiness', ' '))
  assert.equal(request.mock.callCount(), 0)
  await dispatch('readiness', 'fake')
  request.mock.mockImplementation(async () => new Response(null, { status: 401 }))
  await assert.rejects(dispatch('readiness', 'fake'), /401/)
})

test('reject fallback pages, conflicting leases and failed jobs without retries', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => { throw Error('fake') })
  await assert.rejects(dispatch('zatca', 'fake'), /request failed or timed out$/)
  for (const status of [200, 401, 409, 503]) {
    request.mock.mockImplementation(async () => new Response(null, { status }))
    await assert.rejects(dispatch('zatca', 'fake'), /unexpected response/)
  }
  assert.equal(request.mock.callCount(), 5)
})
