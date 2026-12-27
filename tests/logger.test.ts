import assert from 'node:assert/strict'
import { test } from 'node:test'

import { redactPII, redactString } from '../lib/logger'

test('logger: masks emails, Saudi phones, bearer tokens and provider keys', () => {
  const text = redactString(
    'customer ali@example.com phone +966512345678 auth Bearer abc.def.ghi key sk_live_1234567890'
  )
  assert.ok(!text.includes('ali@example.com'))
  assert.ok(!text.includes('512345678'))
  assert.ok(!text.includes('abc.def.ghi'))
  assert.ok(!text.includes('sk_live_1234567890'))
  assert.ok(text.includes('[redacted-email]'))
  assert.ok(text.includes('[redacted-phone]'))
  assert.ok(text.includes('[redacted-key]'))
})

test('logger: drops sensitive object keys recursively', () => {
  const redacted = redactPII({
    orderId: 'order-1',
    email: 'ali@example.com',
    password: 'secret',
    nested: {
      phone: '+966512345678',
      token: 'abc',
      status: 'paid',
    },
  }) as Record<string, unknown>
  assert.equal(redacted.orderId, 'order-1')
  assert.equal(redacted.email, '[redacted]')
  assert.equal(redacted.password, '[redacted]')
  const nested = redacted.nested as Record<string, unknown>
  assert.equal(nested.phone, '[redacted]')
  assert.equal(nested.token, '[redacted]')
  assert.equal(nested.status, 'paid')
})

test('logger: error context keeps safe metadata and redacts embedded PII', () => {
  const error = Object.assign(new Error('failed for ali@example.com'), {
    code: 11000,
    status: 503,
  })
  const redacted = redactPII(error) as Record<string, unknown>
  assert.equal(redacted.name, 'Error')
  assert.equal(redacted.code, 11000)
  assert.equal(redacted.status, 503)
  assert.ok(!String(redacted.message).includes('ali@example.com'))
})
