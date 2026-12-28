import crypto from 'crypto'

import { businessStartingInfo as info } from './business-starting-info'

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export const TOTP_PERIOD_SECONDS = 30
export const TOTP_DIGITS = 6
export const MFA_ISSUER = info.identity.publicNameEn

export function base32Encode(input: Buffer): string {
  let bits = 0
  let value = 0
  let output = ''
  for (const byte of input) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  return output
}

export function base32Decode(input: string): Buffer {
  const normalized = input.toUpperCase().replace(/[^A-Z2-7]/g, '')
  let bits = 0
  let value = 0
  const bytes: number[] = []
  for (const char of normalized) {
    const index = BASE32_ALPHABET.indexOf(char)
    if (index === -1) throw new Error('Invalid base32 character')
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

export function generateTotpSecret(bytes = 20): string {
  return base32Encode(crypto.randomBytes(bytes))
}

function getEncryptionKey(): Buffer {
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error('AUTH_SECRET is required for MFA encryption')
  return crypto.createHash('sha256').update(`mfa:${secret}`).digest()
}

/** Encrypt the TOTP secret at rest with AES-256-GCM keyed by AUTH_SECRET. */
export function encryptMfaSecret(secret: string): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv)
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [
    iv.toString('base64url'),
    tag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.')
}

export function decryptMfaSecret(payload: string): string | null {
  try {
    const [ivPart, tagPart, dataPart] = payload.split('.')
    if (!ivPart || !tagPart || !dataPart) return null
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivPart, 'base64url')
    )
    decipher.setAuthTag(Buffer.from(tagPart, 'base64url'))
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataPart, 'base64url')),
      decipher.final(),
    ])
    return decrypted.toString('utf8')
  } catch {
    return null
  }
}

export function generateTotp(
  secret: string,
  timeMs = Date.now(),
  periodSeconds = TOTP_PERIOD_SECONDS
): string {
  const counter = Math.floor(timeMs / 1000 / periodSeconds)
  const buffer = Buffer.alloc(8)
  buffer.writeUInt32BE(Math.floor(counter / 0x100000000), 0)
  buffer.writeUInt32BE(counter >>> 0, 4)
  const hmac = crypto
    .createHmac('sha1', base32Decode(secret))
    .update(buffer)
    .digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0')
}

function timingSafeStringEqual(left: string, right: string) {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export function verifyTotp(
  secret: string,
  token: string,
  options: { timeMs?: number; window?: number; periodSeconds?: number } = {}
): boolean {
  const normalized = token.replace(/\s+/g, '')
  if (!new RegExp(`^\\d{${TOTP_DIGITS}}$`).test(normalized)) return false
  const timeMs = options.timeMs ?? Date.now()
  const window = options.window ?? 1
  const periodSeconds = options.periodSeconds ?? TOTP_PERIOD_SECONDS
  for (let offset = -window; offset <= window; offset++) {
    const code = generateTotp(
      secret,
      timeMs + offset * periodSeconds * 1000,
      periodSeconds
    )
    if (timingSafeStringEqual(code, normalized)) return true
  }
  return false
}

export function buildOtpAuthUri(input: {
  secret: string
  email: string
  issuer?: string
}) {
  const issuer = input.issuer || MFA_ISSUER
  const label = `${issuer}:${input.email}`
  const params = new URLSearchParams({
    secret: input.secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  })
  return `otpauth://totp/${encodeURIComponent(label)}?${params.toString()}`
}

export function normalizeRecoveryCode(code: string) {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function hashRecoveryCode(code: string) {
  return crypto
    .createHash('sha256')
    .update(`recovery:${normalizeRecoveryCode(code)}`)
    .digest('hex')
}

export function generateRecoveryCodes(count = 8) {
  const codes: string[] = []
  for (let index = 0; index < count; index++) {
    const bytes = crypto.randomBytes(10)
    let raw = ''
    for (const byte of bytes) raw += BASE32_ALPHABET[byte % 32]
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5, 10)}`)
  }
  return codes
}

export type SecondFactorResult =
  | { valid: true; usedRecoveryCodeHash?: string }
  | { valid: false }

/**
 * Verify a sign-in second factor: either the current TOTP code or a one-time
 * recovery code. Returns the matched recovery hash so the caller can consume
 * it atomically in the database.
 */
export function verifySecondFactor(input: {
  encryptedSecret?: string | null
  recoveryCodeHashes?: string[] | null
  token: string
  timeMs?: number
}): SecondFactorResult {
  const token = input.token?.trim() ?? ''
  if (!token) return { valid: false }

  if (/^\d{6}$/.test(token.replace(/\s+/g, '')) && input.encryptedSecret) {
    const secret = decryptMfaSecret(input.encryptedSecret)
    if (secret && verifyTotp(secret, token, { timeMs: input.timeMs })) {
      return { valid: true }
    }
  }

  const normalized = normalizeRecoveryCode(token)
  if (normalized.length >= 8) {
    const hash = hashRecoveryCode(token)
    if (
      (input.recoveryCodeHashes ?? []).some((candidate) =>
        timingSafeStringEqual(candidate, hash)
      )
    ) {
      return { valid: true, usedRecoveryCodeHash: hash }
    }
  }

  return { valid: false }
}
