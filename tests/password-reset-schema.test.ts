import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  RequestPasswordResetSchema,
  ResetPasswordSchema,
} from '../lib/validator'
import { normalizeEmail } from '../lib/utils'

test('email normalization trims and lowercases', () => {
  assert.equal(normalizeEmail('  Contact@HDHDerma.COM '), 'contact@hdhderma.com')
})

test('request password reset schema trims and accepts mixed-case email', () => {
  const parsed = RequestPasswordResetSchema.safeParse({
    email: '  Contact@HDHDerma.COM ',
  })
  assert.equal(parsed.success, true)
  assert.equal(parsed.data?.email, 'Contact@HDHDerma.COM')
  assert.equal(normalizeEmail(parsed.data!.email), 'contact@hdhderma.com')
})

test('request password reset schema rejects invalid emails', () => {
  for (const email of ['', '   ', 'not-an-email', 'a@b', 'a@b..com']) {
    assert.equal(RequestPasswordResetSchema.safeParse({ email }).success, false)
  }
})

test('reset password schema validates policy, confirmation and token', () => {
  const valid = {
    token: 'a'.repeat(64),
    newPassword: 'Valid-Pass-1!',
    confirmPassword: 'Valid-Pass-1!',
  }
  assert.equal(ResetPasswordSchema.safeParse(valid).success, true)
  for (const newPassword of [
    'short1!',
    'alllowercase1!',
    'ALLUPPERCASE1!',
    'NoNumbers!!',
    'NoSpecial123',
  ]) {
    assert.equal(
      ResetPasswordSchema.safeParse({
        token: valid.token,
        newPassword,
        confirmPassword: newPassword,
      }).success,
      false
    )
  }
  assert.equal(
    ResetPasswordSchema.safeParse({
      token: '',
      newPassword: valid.newPassword,
      confirmPassword: valid.confirmPassword,
    }).success,
    false
  )
  const mismatch = ResetPasswordSchema.safeParse({
    ...valid,
    confirmPassword: 'Different-Pass-2@',
  })
  assert.equal(mismatch.success, false)
  assert.ok(
    mismatch.error?.issues.some((issue) =>
      /Passwords don't match/.test(issue.message)
    )
  )
})
