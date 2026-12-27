/**
 * Retry policy for transactional email delivery (Resend).
 * Transient network/5xx/429 failures are retried; validation/auth failures
 * (4xx other than 408/429) fail immediately so callers can surface the error.
 */

export type EmailSendResult = {
  data?: unknown
  error?: {
    message?: string
    statusCode?: number | null
    name?: string
  } | null
}

export function isRetryableEmailError(error: unknown): boolean {
  const value = error as {
    status?: unknown
    statusCode?: unknown
    message?: unknown
    name?: unknown
  }
  const status = Number(value?.statusCode ?? value?.status ?? 0)
  if (status === 408 || status === 425 || status === 429) return true
  if (status >= 500) return true
  if (status >= 400 && status < 500) return false

  const message = String(value?.message ?? error ?? '')
  const name = String(value?.name ?? '')
  if (/rate.?limit|too many|timeout|timed out|fetch failed|econn|enotfound|socket|network/i.test(message))
    return true
  return !/validation|invalid|unauthorized|forbidden|api.?key|domain/i.test(
    `${name} ${message}`
  )
}

function toEmailError(error: unknown): Error {
  if (error instanceof Error) return error
  const value = error as { message?: unknown; statusCode?: unknown; name?: unknown }
  const wrapped = new Error(
    typeof value?.message === 'string'
      ? value.message
      : 'Email delivery failed'
  ) as Error & { statusCode?: unknown; status?: unknown }
  if (value?.statusCode !== undefined) wrapped.statusCode = value.statusCode
  if (value?.name && typeof value.name === 'string') wrapped.name = value.name
  return wrapped
}

export async function withEmailRetry<T extends EmailSendResult>(
  send: () => Promise<T>,
  options: {
    attempts?: number
    baseDelayMs?: number
    sleep?: (ms: number) => Promise<void>
    onRetry?: (attempt: number, error: unknown) => void
  } = {}
): Promise<{ result: T; attempts: number }> {
  const attempts = Math.max(1, options.attempts ?? 3)
  const baseDelayMs = options.baseDelayMs ?? 300
  const sleep =
    options.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))

  let lastError: unknown
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const result = await send()
      if (!result?.error) return { result, attempts: attempt }
      lastError = toEmailError(result.error)
      if (!isRetryableEmailError(lastError)) throw lastError
    } catch (error) {
      lastError = toEmailError(error)
      if (!isRetryableEmailError(lastError)) throw lastError
    }

    if (attempt < attempts) {
      options.onRetry?.(attempt, lastError)
      await sleep(baseDelayMs * 2 ** (attempt - 1))
    }
  }
  throw lastError ?? new Error('Email delivery failed')
}
