import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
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
