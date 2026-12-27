/**
 * Structured, PII-safe server logger.
 *
 * Never pass request bodies, raw provider payloads, emails, phone numbers,
 * passwords or tokens. Even if a string slips through, redactPII() masks
 * common patterns and sensitive object keys before writing a JSON line.
 */

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const SAUDI_PHONE_PATTERN = /(?:\+?966|00966|0)5\d{8}\b/g
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi
const PROVIDER_KEY_PATTERN =
  /\b(?:sk|pk|rk|whsec|re|tk|ut)_(?:live|test)_[A-Za-z0-9_-]+|\btk_(?:live|test)_[A-Za-z0-9_-]+/gi
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g
const SENSITIVE_KEY =
  /pass(word)?|secret|token|authorization|cookie|^otp$|otpId|recovery|twoFactor|email|phone|address|name$/i
const MAX_DEPTH = 4
const MAX_STRING = 1000

export function redactString(value: string): string {
  return value
    .replace(EMAIL_PATTERN, '[redacted-email]')
    .replace(SAUDI_PHONE_PATTERN, '[redacted-phone]')
    .replace(BEARER_PATTERN, 'Bearer [redacted]')
    .replace(PROVIDER_KEY_PATTERN, '[redacted-key]')
    .replace(JWT_PATTERN, '[redacted-token]')
    .slice(0, MAX_STRING)
}

export function redactPII(
  value: unknown,
  depth = 0,
  seen = new WeakSet<object>()
): unknown {
  if (depth > MAX_DEPTH) return '[truncated]'
  if (value === null || value === undefined) return value
  if (typeof value === 'string') return redactString(value)
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (value instanceof Date) return value.toISOString()
  if (value instanceof Error) {
    const code = (value as { code?: unknown }).code
    const status = (value as { status?: unknown }).status
    const statusCode = (value as { statusCode?: unknown }).statusCode
    return {
      name: value.name,
      message: redactString(value.message),
      ...(code !== undefined ? { code } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(statusCode !== undefined ? { statusCode } : {}),
    }
  }
  if (Array.isArray(value)) {
    return value
      .slice(0, 30)
      .map((entry) => redactPII(entry, depth + 1, seen))
  }
  if (typeof value === 'object') {
    if (seen.has(value as object)) return '[circular]'
    seen.add(value as object)
    const output: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(
      value as Record<string, unknown>
    )) {
      if (SENSITIVE_KEY.test(key)) {
        output[key] = '[redacted]'
        continue
      }
      output[key] = redactPII(entry, depth + 1, seen)
    }
    return output
  }
  return String(value)
}

type LogLevel = 'info' | 'warn' | 'error'

function write(level: LogLevel, message: string, context?: unknown) {
  const entry = {
    level,
    timestamp: new Date().toISOString(),
    message: redactString(message),
    ...(context === undefined ? {} : { context: redactPII(context) }),
  }
  const line = JSON.stringify(entry)
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.info(line)
}

export const logger = {
  info(message: string, context?: unknown) {
    write('info', message, context)
  },
  warn(message: string, context?: unknown) {
    write('warn', message, context)
  },
  error(message: string, context?: unknown) {
    write('error', message, context)
  },
}
