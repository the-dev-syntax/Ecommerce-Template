import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  EXPIRY_WARNING_DAYS,
  getExpiryAlerts,
  getExpiryWarningCutoff,
  getProductExpiryStatus,
  isProductExpired,
  normalizeExpiryDate,
  toDateInputValue,
} from '../lib/product-expiry'

test('normalizeExpiryDate: date-only values are stored at end of UTC day', () => {
  assert.equal(
    normalizeExpiryDate('2027-01-15')?.toISOString(),
    '2027-01-15T23:59:59.999Z'
  )
  assert.equal(normalizeExpiryDate(''), null)
  assert.equal(normalizeExpiryDate(null), null)
  assert.equal(normalizeExpiryDate(undefined), null)
  assert.equal(normalizeExpiryDate('not-a-date'), null)
})

test('toDateInputValue: round-trips date-only values for the admin form', () => {
  assert.equal(toDateInputValue('2027-01-15'), '2027-01-15')
  assert.equal(
    toDateInputValue(new Date('2027-01-15T23:59:59.999Z')),
    '2027-01-15'
  )
  assert.equal(toDateInputValue(null), '')
})

test('getProductExpiryStatus: evaluates internal expiry states', () => {
  const now = new Date('2027-01-01T12:00:00.000Z')
  assert.equal(getProductExpiryStatus(null, { now }), 'not_applicable')
  assert.equal(getProductExpiryStatus('2027-01-15', { now }), 'expiring_soon')
  assert.equal(
    getProductExpiryStatus('2027-01-15', { now, warningDays: 5 }),
    'valid'
  )
  assert.equal(getProductExpiryStatus('2026-12-31', { now }), 'expired')
  assert.equal(isProductExpired('2026-12-31', now), true)
  assert.equal(isProductExpired('2027-01-15', now), false)
  assert.equal(isProductExpired(null, now), false)
})

test('getProductExpiryStatus: honours exact warning-boundary timestamps', () => {
  const now = new Date('2027-01-01T12:00:00.000Z')
  const cutoff = getExpiryWarningCutoff(now)
  assert.equal(cutoff.toISOString(), '2027-01-31T12:00:00.000Z')
  assert.equal(EXPIRY_WARNING_DAYS, 30)
  assert.equal(
    getProductExpiryStatus(new Date(cutoff.getTime()), { now }),
    'expiring_soon'
  )
  assert.equal(
    getProductExpiryStatus(new Date(cutoff.getTime() + 1), { now }),
    'valid'
  )
  assert.equal(
    getProductExpiryStatus(new Date(now.getTime()), { now }),
    'expiring_soon'
  )
  assert.equal(
    getProductExpiryStatus(new Date(now.getTime() - 1), { now }),
    'expired'
  )
  assert.equal(
    getExpiryWarningCutoff(now, 5).toISOString(),
    '2027-01-06T12:00:00.000Z'
  )
})

test('getExpiryAlerts: filters, sorts and counts internal expiry alerts', () => {
  const now = new Date('2027-01-01T12:00:00.000Z')
  const products = [
    { name: 'valid', expiryDate: '2027-06-30' },
    { name: 'no-expiry', expiryDate: null },
    { name: 'expired-late', expiryDate: '2026-12-20' },
    { name: 'expiring-late', expiryDate: '2027-01-25' },
    { name: 'expired-early', expiryDate: '2026-12-01' },
    { name: 'expiring-soon', expiryDate: '2027-01-05' },
  ]

  const { alerts, expiredCount, expiringSoonCount } = getExpiryAlerts(
    products,
    { now }
  )
  assert.deepEqual(
    alerts.map((alert) => [alert.product.name, alert.status]),
    [
      ['expired-early', 'expired'],
      ['expired-late', 'expired'],
      ['expiring-soon', 'expiring_soon'],
      ['expiring-late', 'expiring_soon'],
    ]
  )
  assert.equal(expiredCount, 2)
  assert.equal(expiringSoonCount, 2)

  const narrow = getExpiryAlerts(products, { now, warningDays: 5 })
  assert.deepEqual(
    narrow.alerts.map((alert) => alert.product.name),
    ['expired-early', 'expired-late', 'expiring-soon']
  )
})
