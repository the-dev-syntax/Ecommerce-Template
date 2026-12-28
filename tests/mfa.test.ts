import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  base32Decode,
  base32Encode,
  buildOtpAuthUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateRecoveryCodes,
  generateTotp,
  generateTotpSecret,
  hashRecoveryCode,
  verifySecondFactor,
  verifyTotp,
} from '../lib/mfa'

process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-auth-secret-for-mfa'

test('mfa: base32 round-trips arbitrary bytes', () => {
  const input = Buffer.from([0, 1, 2, 3, 250, 251, 252, 253, 254, 255])
  assert.deepEqual(base32Decode(base32Encode(input)), input)
})

test('mfa: TOTP matches the RFC 6238-style time step and validates with window', () => {
  const secret = generateTotpSecret()
  const now = 1_700_000_000_000
  const code = generateTotp(secret, now)
  assert.match(code, /^\d{6}$/)
  assert.equal(verifyTotp(secret, code, { timeMs: now }), true)
  assert.equal(verifyTotp(secret, code, { timeMs: now + 30_000 }), true)
  assert.equal(verifyTotp(secret, code, { timeMs: now + 10 * 30_000 }), false)
  assert.equal(verifyTotp(secret, '000000', { timeMs: now }), false)
})

test('mfa: the TOTP secret is encrypted at rest and decrypts back', () => {
  const secret = generateTotpSecret()
  const encrypted = encryptMfaSecret(secret)
  assert.notEqual(encrypted, secret)
  assert.equal(decryptMfaSecret(encrypted), secret)
  assert.equal(decryptMfaSecret('not-a-valid-payload'), null)
})

test('mfa: otpauth URI carries secret, issuer and algorithm', () => {
  const secret = generateTotpSecret()
  const uri = buildOtpAuthUri({ secret, email: 'admin@essentialvital.com' })
  assert.ok(uri.startsWith('otpauth://totp/'))
  assert.ok(uri.includes(`secret=${secret}`))
  assert.ok(uri.includes('issuer=Naqaa+Elseha+Pharmacy'))
  assert.ok(uri.includes('algorithm=SHA1'))
})

test('mfa: second factor accepts TOTP and one-time recovery codes', () => {
  const secret = generateTotpSecret()
  const encryptedSecret = encryptMfaSecret(secret)
  const now = 1_700_000_000_000
  const totp = generateTotp(secret, now)

  const totpResult = verifySecondFactor({
    encryptedSecret,
    recoveryCodeHashes: [],
    token: totp,
    timeMs: now,
  })
  assert.deepEqual(totpResult, { valid: true })

  const [code] = generateRecoveryCodes(2)
  const hash = hashRecoveryCode(code)
  const recoveryResult = verifySecondFactor({
    encryptedSecret,
    recoveryCodeHashes: [hash],
    token: code.toLowerCase(),
  })
  assert.equal(recoveryResult.valid, true)
  if (recoveryResult.valid) {
    assert.equal(recoveryResult.usedRecoveryCodeHash, hash)
  }

  const wrong = verifySecondFactor({
    encryptedSecret,
    recoveryCodeHashes: [hash],
    token: 'WRONG-CODE',
  })
  assert.deepEqual(wrong, { valid: false })
})
