import { logger } from '@/lib/logger'
import { redis } from './redis'
import { Ratelimit } from '@upstash/ratelimit'
import { headers } from 'next/headers'
import { formatSeconds, normalizeEmail } from './utils'
import { pickClientIp } from './client-ip'

/**
 * Rate-limit outage policy (documented in README-production.md §2.4):
 * - Security-critical flows (sign-in, registration/email, password reset, OTP
 *   verification) fail CLOSED with a controlled retryable error so an outage
 *   cannot be used to bypass brute-force protection.
 * - Availability-sensitive browse/cart/currency and phone-verification
 *   limiters fail OPEN and log the outage; the underlying business checks
 *   (stock, server-price revalidation, Tawked verification) still run.
 * All calls time out after 3s so a hanging Redis never stalls a request.
 */
const LIMITER_TIMEOUT_MS = 3000

type LimiterResult = { success: boolean; reset: number }
type LimiterPolicy = 'fail-closed' | 'fail-open'

async function runLimiter<T extends LimiterResult[]>(
  promise: Promise<T>,
  label: string,
  policy: 'fail-closed'
): Promise<T>
async function runLimiter<T extends LimiterResult>(
  promise: Promise<T>,
  label: string,
  policy: 'fail-closed'
): Promise<T>
async function runLimiter<T extends LimiterResult>(
  promise: Promise<T>,
  label: string,
  policy: 'fail-open'
): Promise<T | null>
async function runLimiter<T>(
  promise: Promise<T>,
  label: string,
  policy: LimiterPolicy
): Promise<T | null> {
  try {
    return await promise
  } catch (error) {
    logger.error(
      `Rate limiter unavailable (${label}, ${policy}):`,
      error instanceof Error ? error.name : 'Unknown error'
    )
    if (policy === 'fail-open') return null
    throw new Error(
      'Rate limiting is temporarily unavailable. Please try again shortly.'
    )
  }
}

// IP-based Auth Action Limiter (5 requests per 1 minute)
const authActionLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, '1 m'),
  prefix: 'v1:ratelimit:auth-action',
  timeout: LIMITER_TIMEOUT_MS,
})

/**
 * Rapid-fire protection: Prevents an IP from hammering Auth actions
 * (Register, Update Email, Resend Email) before any DB work is done.
 */
export async function limitAuthActionsByIP() {
  const ip = await getIP()
  const result = await runLimiter(
    authActionLimiter.limit(ip),
    'auth-action',
    'fail-closed'
  )
  if (!result.success) {
    const retrySeconds = Math.ceil((result.reset - Date.now()) / 1000)
    throw new Error(`Too many requests. Please wait ${formatSeconds(retrySeconds)}`)
  }
}

// Public, unauthenticated actions that still touch the database. These are
// deliberately generous: they only need to stop scripted abuse, not normal
// cart interaction.
const cartPricingIpLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(60, '1 m'),
  prefix: 'v1:ratelimit:cart-pricing',
  timeout: LIMITER_TIMEOUT_MS,
})

/** Limit cart repricing triggered from the client store. */
export async function limitCartPricingByIP() {
  const ip = await getIP()
  const result = await runLimiter(
    cartPricingIpLimit.limit(ip),
    'cart-pricing',
    'fail-open'
  )
  if (result && !result.success)
    throw new Error('Too many cart updates. Please wait a moment.')
}

// Public catalogue reads (search and filters). Generous enough for normal
// browsing and pagination, strict enough to stop scripted scraping.
const catalogReadIpLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(120, '1 m'),
  prefix: 'v1:ratelimit:catalog-read',
  timeout: LIMITER_TIMEOUT_MS,
})

/** Limit unauthenticated catalogue/search reads. */
export async function limitCatalogReadsByIP() {
  const ip = await getIP()
  const result = await runLimiter(
    catalogReadIpLimit.limit(ip),
    'catalog-read',
    'fail-open'
  )
  if (result && !result.success)
    throw new Error('Too many requests. Please wait a moment.')
}

const currencyIpLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, '1 m'),
  prefix: 'v1:ratelimit:currency',
  timeout: LIMITER_TIMEOUT_MS,
})

/** Limit currency-switch writes (one cookie write per change). */
export async function limitCurrencyChangesByIP() {
  const ip = await getIP()
  const result = await runLimiter(
    currencyIpLimit.limit(ip),
    'currency',
    'fail-open'
  )
  if (result && !result.success)
    throw new Error('Too many currency changes. Please wait a moment.')
}

// Phone verification: per-account buckets (the number-level cap is enforced by
// Tawked itself). Fail open if Redis is unavailable so checkout is not blocked
// by the limiter — the verification check itself still always runs.
const phoneStartUserLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, '10 m'),
  prefix: 'v1:ratelimit:phone-start',
  timeout: LIMITER_TIMEOUT_MS,
})

export async function limitPhoneVerificationStart(userId: string) {
  const result = await runLimiter(
    phoneStartUserLimit.limit(userId),
    'phone-start',
    'fail-open'
  )
  if (result && !result.success) {
    const retrySeconds = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))
    throw new Error(
      `Too many verification codes requested. Please wait ${formatSeconds(retrySeconds)}`
    )
  }
}

const phoneCheckUserLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(20, '10 m'),
  prefix: 'v1:ratelimit:phone-check',
  timeout: LIMITER_TIMEOUT_MS,
})

export async function limitPhoneVerificationCheck(userId: string) {
  const result = await runLimiter(
    phoneCheckUserLimit.limit(userId),
    'phone-check',
    'fail-open'
  )
  if (result && !result.success) {
    const retrySeconds = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))
    throw new Error(
      `Too many verification attempts. Please wait ${formatSeconds(retrySeconds)}`
    )
  }
}

/** Client IP for Tawked's per-IP protection guard. */
export async function getClientIp() {
  return getIP()
}

// Credential sign-in limiters: slow down brute force and credential stuffing.
// Per-IP catches distributed email guessing; per-email catches many IPs
// targeting one account. Successful sign-ins count too, so keep the windows
// high enough for normal use.
const signInIpLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(30, '10 m'),
  prefix: 'v1:ratelimit:sign-in-ip',
  timeout: LIMITER_TIMEOUT_MS,
})

const signInEmailLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, '10 m'),
  prefix: 'v1:ratelimit:sign-in-email',
  timeout: LIMITER_TIMEOUT_MS,
})

export async function limitSignInAttempts(email: string) {
  const ip = await getIP()
  const normalized = normalizeEmail(email)

  const [byIp, byEmail] = await runLimiter(
    Promise.all([signInIpLimit.limit(ip), signInEmailLimit.limit(normalized)]),
    'sign-in',
    'fail-closed'
  )

  if (!byIp.success || !byEmail.success) {
    const reset = Math.max(byIp.reset, byEmail.reset)
    const retrySeconds = Math.max(1, Math.ceil((reset - Date.now()) / 1000))
    throw new Error(
      `Too many sign-in attempts. Please wait ${formatSeconds(retrySeconds)}`
    )
  }
}

// Password reset request limiters: stop inbox flooding and email probing.
const passwordResetIpLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, '15 m'),
  prefix: 'v1:ratelimit:password-reset-ip',
  timeout: LIMITER_TIMEOUT_MS,
})

const passwordResetEmailLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(3, '15 m'),
  prefix: 'v1:ratelimit:password-reset-email',
  timeout: LIMITER_TIMEOUT_MS,
})

const passwordResetConfirmIpLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(20, '15 m'),
  prefix: 'v1:ratelimit:password-reset-confirm-ip',
  timeout: LIMITER_TIMEOUT_MS,
})

export async function limitPasswordResetRequests(email: string) {
  const ip = await getIP()
  const normalized = normalizeEmail(email)

  const [byIp, byEmail] = await runLimiter(
    Promise.all([
      passwordResetIpLimit.limit(ip),
      passwordResetEmailLimit.limit(normalized),
    ]),
    'password-reset',
    'fail-closed'
  )

  if (!byIp.success || !byEmail.success) {
    const reset = Math.max(byIp.reset, byEmail.reset)
    const retrySeconds = Math.max(1, Math.ceil((reset - Date.now()) / 1000))
    throw new Error(
      `Too many reset requests. Please wait ${formatSeconds(retrySeconds)}`
    )
  }
}

export async function limitPasswordResetConfirm() {
  const ip = await getIP()
  const result = await runLimiter(
    passwordResetConfirmIpLimit.limit(ip),
    'password-reset-confirm',
    'fail-closed'
  )

  if (!result.success) {
    const retrySeconds = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))
    throw new Error(
      `Too many attempts. Please wait ${formatSeconds(retrySeconds)}`
    )
  }
}

// Contact form: 5 submissions per 10 minutes per IP (fail closed to protect
// transactional email reputation when Redis is unavailable).
const contactIpLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, '10 m'),
  prefix: 'v1:ratelimit:contact',
  timeout: LIMITER_TIMEOUT_MS,
})

export async function limitContactMessagesByIP() {
  const ip = await getIP()
  const result = await runLimiter(
    contactIpLimit.limit(ip),
    'contact',
    'fail-closed'
  )
  if (!result.success) {
    const retry = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))
    throw new Error(
      `Too many messages. Please wait ${formatSeconds(retry)} before trying again.`
    )
  }
}

// Email limiter (use sliding window) ==> 3 attempts per 5 minutes per email address
const emailResendLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(3, '5 m'),
  prefix: 'v1:ratelimit:email-resend',
  timeout: LIMITER_TIMEOUT_MS,
})

// IP limiter (use sliding window) ==> 8 attempts per 20 minutes per IP address
const ipTokenAttemptLimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(8, '20 m'),
  prefix: 'v1:ratelimit:token-attempts',
  timeout: LIMITER_TIMEOUT_MS,
})

async function getIP() {
  const h = await headers()
  const ip = pickClientIp((name) => h.get(name), process.env.TRUSTED_IP_HEADER)
  if (ip) return ip

  // A user-agent bucket is shared by every visitor with the same browser, so
  // it is both useless as a limiter and usable to lock other people out. Fail
  // closed in production instead of silently disabling rate limits.
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Unable to determine the client IP. Set TRUSTED_IP_HEADER or run behind a proxy that sets x-real-ip/x-forwarded-for.'
    )
  }

  return `fallback:${h.get('user-agent') ?? 'unknown'}`
}

export async function checkAndSetEmailRateLimit(email: string) {
  const normalized = email.toLowerCase().trim()
  const result = await runLimiter(
    emailResendLimit.limit(normalized),
    'email-resend',
    'fail-closed'
  )

  if (!result.success) {
    const retry = Math.ceil((result.reset - Date.now()) / 1000)
    throw new Error(
      `Please wait ${formatSeconds(retry)} before requesting another email`
    )
  }
}

export async function incrementIPEmailTokenAttempt() {
  const ip = await getIP()
  const result = await runLimiter(
    ipTokenAttemptLimit.limit(ip),
    'token-attempts',
    'fail-closed'
  )

  if (!result.success) {
    const retry = Math.ceil((result.reset - Date.now()) / 1000)
    throw new Error(`Too many invalid attempts - try again in ${formatSeconds(retry)}`)
  }
}

// optional: usually not needed
export async function resetIPAttempt() {
  try {
    const ip = await getIP()
    // Use the library's reset instead of KEYS (which scans the whole keyspace
    // and can block Redis on a busy deployment).
    await ipTokenAttemptLimit.resetUsedTokens(ip)
  } catch (error) {
    // Best-effort cleanup: a successful verification must not be reported as
    // failed because the limiter or the IP header is unavailable.
    logger.error(
      'Unable to reset the IP attempt bucket:',
      error instanceof Error ? error.name : 'Unknown error'
    )
  }
}
