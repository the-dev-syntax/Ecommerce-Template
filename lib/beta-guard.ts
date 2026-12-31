import { betaConfig } from './deployment-profile'

type EnvLike = Record<string, string | undefined>

const MIN_SECRET_LENGTH = 16

function parseUrl(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

export function normalizeResendApiKey(raw: string | undefined): string {
  return String(raw || '')
    .trim()
    .replace(/^RESEND_API_KEY\s*=\s*/i, '')
    .replace(/^["']|["']$/g, '')
    .replace(/^Bearer\s+/i, '')
    .trim()
}

export function validateBetaMongoUri(uri: string | undefined): {
  host: string
  database: string
} {
  const raw = String(uri || '').trim()
  if (!raw) throw new Error('Beta MongoDB URI is required')
  const parsed = parseUrl(raw)
  if (!parsed) throw new Error('Beta MongoDB URI is malformed')
  if (parsed.protocol !== 'mongodb+srv:') {
    throw new Error('Beta MongoDB URI must use mongodb+srv://')
  }
  const host = parsed.hostname.toLowerCase()
  if (host !== betaConfig.mongoHost) {
    throw new Error('Beta MongoDB host is not allowed')
  }
  const path = parsed.pathname.replace(/^\//, '')
  if (!path || path.includes('/')) {
    throw new Error('Beta MongoDB URI must include an explicit database name')
  }
  let database: string
  try {
    database = decodeURIComponent(path)
  } catch {
    throw new Error('Beta MongoDB URI is malformed')
  }
  if (database !== betaConfig.mongoDatabase) {
    throw new Error('Beta only permits the test database')
  }
  return { host, database }
}

export function validateBetaRedisConfig(env: EnvLike = process.env): {
  url: string
  token: string
} {
  const rawUrl = String(env.UPSTASH_REDIS_REST_URL || '').trim()
  const rawToken = String(env.UPSTASH_REDIS_REST_TOKEN || '').trim()
  if (!rawUrl) throw new Error('Beta Redis URL is required')
  if (!rawToken) throw new Error('Beta Redis token is required')
  const parsed = parseUrl(rawUrl)
  if (
    !parsed ||
    parsed.protocol !== 'https:' ||
    parsed.username ||
    parsed.password ||
    parsed.hostname.toLowerCase() !== betaConfig.redisHost ||
    (parsed.pathname !== '' && parsed.pathname !== '/') ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error('Beta Redis URL is invalid or not the beta instance')
  }
  if (
    rawToken.length < MIN_SECRET_LENGTH ||
    /\s/.test(rawToken) ||
    /^["']|["']$/.test(rawToken) ||
    /^Bearer\s+/i.test(rawToken) ||
    /^UPSTASH_/i.test(rawToken)
  ) {
    throw new Error('Beta Redis token is invalid')
  }
  return { url: parsed.origin, token: rawToken }
}

export function validateBetaResendKey(env: EnvLike = process.env): string {
  if (!String(env.RESEND_API_KEY || '').trim()) {
    throw new Error('Beta RESEND_API_KEY is required')
  }
  const key = normalizeResendApiKey(env.RESEND_API_KEY)
  if (key.length < MIN_SECRET_LENGTH || /[\s"'`]/.test(key)) {
    throw new Error('Beta RESEND_API_KEY is invalid')
  }
  return key
}

export function validateBetaSiteUrl(env: EnvLike = process.env): string {
  const raw = String(
    env.NEXT_PUBLIC_SITE_URL ||
      env.NEXT_PUBLIC_SERVER_URL ||
      env.SITE_URL ||
      ''
  ).trim()
  if (!raw) throw new Error('Beta NEXT_PUBLIC_SITE_URL is required')
  const parsed = parseUrl(raw)
  if (
    !parsed ||
    parsed.protocol !== 'https:' ||
    parsed.username ||
    parsed.password ||
    parsed.origin !== betaConfig.siteOrigin ||
    (parsed.pathname !== '' && parsed.pathname !== '/') ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error(`Beta NEXT_PUBLIC_SITE_URL must be ${betaConfig.siteOrigin}`)
  }
  if (env.NEXT_PUBLIC_BASE_URL) {
    const base = parseUrl(env.NEXT_PUBLIC_BASE_URL.trim())
    if (!base || base.origin !== betaConfig.siteOrigin) {
      throw new Error('Beta NEXT_PUBLIC_BASE_URL must target the beta origin')
    }
  }
  if (env.TRUSTED_IP_HEADER !== 'x-nf-client-connection-ip') {
    throw new Error('Beta TRUSTED_IP_HEADER must be x-nf-client-connection-ip')
  }
  return parsed.origin
}

export function validateNoLiveBetaIntegrations(env: EnvLike = process.env): void {
  if (String(env.ZATCA_ENV || '').trim().toLowerCase() === 'production') {
    throw new Error('Live ZATCA reporting is not allowed in beta')
  }
  const stripe = String(env.STRIPE_SECRET_KEY || '').trim()
  if (/^(sk|rk)_live_/.test(stripe)) {
    throw new Error('Live Stripe credentials are not allowed in beta')
  }
  const moyasar = String(env.MOYASAR_SECRET_KEY || '').trim()
  if (/^sk_live_/i.test(moyasar)) {
    throw new Error('Live Moyasar credentials are not allowed in beta')
  }
  const paypalUrl = String(env.PAYPAL_API_URL || '').trim().toLowerCase()
  if (paypalUrl && !paypalUrl.includes('sandbox') && paypalUrl.includes('paypal.com')) {
    throw new Error('Live PayPal API is not allowed in beta')
  }
  if (String(env.CRON_SECRET || '').trim()) {
    throw new Error('Scheduler credentials are not allowed in the beta storefront')
  }
}

export function assertBetaEmailRecipient(to: unknown): string {
  const recipients = (Array.isArray(to) ? to : [to])
    .map((value) => String(value || '').trim().toLowerCase())
    .filter(Boolean)
  if (
    !recipients.length ||
    recipients.some((recipient) => recipient !== betaConfig.testEmail)
  ) {
    throw new Error('Beta email delivery is restricted to the test mailbox')
  }
  return betaConfig.testEmail
}

export function assertBetaSenderSettings(
  senderEmail: string | null | undefined,
  replyTo: string | null | undefined
): void {
  const from = String(senderEmail || '').trim().toLowerCase()
  const resolvedReplyTo = String(replyTo || senderEmail || '')
    .trim()
    .toLowerCase()
  if (from !== betaConfig.testEmail || resolvedReplyTo !== betaConfig.testEmail) {
    throw new Error(`Beta email sender/reply-to must be ${betaConfig.testEmail}`)
  }
}

export function listBetaConfigErrors(env: EnvLike = process.env): string[] {
  const errors: string[] = []
  const record = (fn: () => unknown) => {
    try {
      fn()
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'Invalid beta configuration')
    }
  }
  if (env.DEPLOY_TARGET?.trim().toLowerCase() !== 'beta') {
    errors.push('DEPLOY_TARGET must be beta')
  }
  if (env.NEXT_PUBLIC_DEPLOY_TARGET?.trim().toLowerCase() !== 'beta') {
    errors.push('NEXT_PUBLIC_DEPLOY_TARGET must be beta')
  }
  record(() => validateBetaSiteUrl(env))
  record(() => validateBetaMongoUri(env.MONGODB_URI))
  record(() => {
    if (!String(env.AUTH_SECRET || '').trim() || String(env.AUTH_SECRET).trim().length < 32) {
      throw new Error('Beta AUTH_SECRET is missing or too short')
    }
  })
  record(() => validateBetaRedisConfig(env))
  record(() => validateBetaResendKey(env))
  record(() => validateNoLiveBetaIntegrations(env))
  return errors
}

export function assertValidBetaConfig(env: EnvLike = process.env): void {
  const errors = listBetaConfigErrors(env)
  if (errors.length) {
    throw new Error(`Invalid beta deployment configuration: ${errors.join('; ')}`)
  }
}
