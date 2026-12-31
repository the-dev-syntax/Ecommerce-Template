/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from 'node:assert/strict'
import { test } from 'node:test'

type FakeCall = { prefix: string; key: string; timeout?: number }

const fake = {
  calls: [] as FakeCall[],
  buckets: new Map<string, number[]>(),
  headers: {} as Record<string, string>,
  now: 1_800_000_000_000,
  failAll: false,
  failPrefix: '' as string,
  resetCalls: [] as string[],
  logs: [] as any[][],
}

function parseWindow(window: string): number {
  const match = /^(\d+)\s*(ms|s|m|h|d)$/.exec(window.trim())
  if (!match) throw new Error(`Unsupported fake window: ${window}`)
  const value = Number(match[1])
  const unit = match[2]
  const factor =
    unit === 'ms' ? 1 : unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000
  return value * factor
}

class FakeRatelimit {
  constructor(private readonly options: any) {}
  static slidingWindow(tokens: number, window: string) {
    return { tokens, window }
  }
  async limit(key: string) {
    const prefix = this.options.prefix as string
    fake.calls.push({
      prefix,
      key,
      timeout: this.options.timeout,
    })
    if (fake.failAll || (fake.failPrefix && prefix.startsWith(fake.failPrefix))) {
      throw new Error('redis timeout')
    }
    const windowMs = parseWindow(this.options.limiter.window)
    const tokens = this.options.limiter.tokens as number
    const bucketKey = `${prefix}:${key}`
    const previous = fake.buckets.get(bucketKey) ?? []
    const recent = previous.filter((timestamp) => timestamp > fake.now - windowMs)
    if (recent.length >= tokens) {
      fake.buckets.set(bucketKey, recent)
      return { success: false, reset: recent[0] + windowMs }
    }
    recent.push(fake.now)
    fake.buckets.set(bucketKey, recent)
    return { success: true, reset: fake.now + windowMs }
  }
  async resetUsedTokens(key: string) {
    fake.resetCalls.push(key)
    for (const bucketKey of [...fake.buckets.keys()]) {
      if (bucketKey.endsWith(`:${key}`)) fake.buckets.delete(bucketKey)
    }
  }
}

function installStubs() {
  const stubs: Record<string, { id: string; previous: NodeModule | undefined }> = {}
  function stub(path: string, exports: unknown) {
    const id = require.resolve(path)
    const previous = require.cache[id]
    require.cache[id] = { id, filename: id, loaded: true, exports } as NodeModule
    stubs[path] = { id, previous }
  }
  stub('@upstash/ratelimit', { Ratelimit: FakeRatelimit })
  stub('@upstash/redis', { Redis: { fromEnv: () => ({}) } })
  stub('../lib/redis', { redis: {} })
  stub('next/headers', {
    headers: async () => ({
      get: (name: string) => fake.headers[name.toLowerCase()] ?? null,
    }),
  })
  stub('../lib/logger', {
    logger: {
      info: (...args: any[]) => fake.logs.push(args),
      warn: (...args: any[]) => fake.logs.push(args),
      error: (...args: any[]) => fake.logs.push(args),
    },
  })
  return () => {
    for (const entry of Object.values(stubs)) {
      if (entry.previous) require.cache[entry.id] = entry.previous
      else delete require.cache[entry.id]
    }
  }
}

function resetFake() {
  fake.calls = []
  fake.buckets.clear()
  fake.failAll = false
  fake.failPrefix = ''
  fake.resetCalls = []
  fake.logs = []
  fake.now = Date.now()
  fake.headers = { 'x-nf-client-connection-ip': '203.0.113.10' }
}

test('password reset rate limiters', async (t) => {
  const restore = installStubs()
  const env = process.env as Record<string, string | undefined>
  const previousNodeEnv = env.NODE_ENV
  const previousTrustedHeader = env.TRUSTED_IP_HEADER
  env.TRUSTED_IP_HEADER = 'x-nf-client-connection-ip'
  t.after(() => {
    restore()
    if (previousNodeEnv === undefined) delete env.NODE_ENV
    else env.NODE_ENV = previousNodeEnv
    if (previousTrustedHeader === undefined) delete env.TRUSTED_IP_HEADER
    else env.TRUSTED_IP_HEADER = previousTrustedHeader
  })
  const limiter = await import('../lib/rate-limit')

  await t.test('uses the trusted Netlify client IP header, not spoofable forwarded values', async () => {
    resetFake()
    fake.headers['x-forwarded-for'] = '1.2.3.4'
    await limiter.limitPasswordResetRequests('contact@hdhderma.com')
    assert.ok(
      fake.calls.every((call) => call.key !== '1.2.3.4'),
      'must not use spoofed X-Forwarded-For'
    )
    const ipCall = fake.calls.find((call) =>
      call.prefix.startsWith('v1:ratelimit:password-reset-ip')
    )
    assert.equal(ipCall?.key, '203.0.113.10')
    assert.equal(ipCall?.timeout, 3000)
  })

  await t.test('allows 3 per normalized email per 15 minutes', async () => {
    resetFake()
    for (let index = 0; index < 3; index++) {
      fake.headers['x-nf-client-connection-ip'] = `198.51.100.${index + 1}`
      await limiter.limitPasswordResetRequests(
        index === 0 ? '  Contact@HDHDerma.COM ' : 'contact@hdhderma.com'
      )
    }
    fake.headers['x-nf-client-connection-ip'] = '198.51.100.99'
    await assert.rejects(
      () => limiter.limitPasswordResetRequests('contact@hdhderma.com'),
      /Too many reset requests\. Please wait 15m 0s/
    )
    const emailKeys = fake.calls
      .filter((call) => call.prefix.startsWith('v1:ratelimit:password-reset-email'))
      .map((call) => call.key)
    assert.deepEqual(emailKeys, Array(4).fill('contact@hdhderma.com'))
  })

  await t.test('allows 5 per IP per 15 minutes across different emails', async () => {
    resetFake()
    for (let index = 0; index < 5; index++) {
      await limiter.limitPasswordResetRequests(`user${index}@example.invalid`)
    }
    await assert.rejects(
      () => limiter.limitPasswordResetRequests('user5@example.invalid'),
      /Too many reset requests/
    )
    const ipCalls = fake.calls.filter((call) =>
      call.prefix.startsWith('v1:ratelimit:password-reset-ip')
    )
    assert.equal(ipCalls.length, 6)
    assert.ok(ipCalls.every((call) => call.key === '203.0.113.10'))
  })

  await t.test('allows 20 reset confirmations per IP per 15 minutes', async () => {
    resetFake()
    for (let index = 0; index < 20; index++) {
      await limiter.limitPasswordResetConfirm()
    }
    await assert.rejects(
      () => limiter.limitPasswordResetConfirm(),
      /Too many attempts\. Please wait 15m 0s/
    )
  })

  await t.test('fails closed when Redis is unavailable, with a safe log entry', async () => {
    resetFake()
    fake.failAll = true
    await assert.rejects(
      () => limiter.limitPasswordResetRequests('contact@hdhderma.com'),
      /Rate limiting is temporarily unavailable/
    )
    await assert.rejects(
      () => limiter.limitPasswordResetConfirm(),
      /Rate limiting is temporarily unavailable/
    )
    const logText = JSON.stringify(fake.logs)
    assert.match(logText, /password-reset/)
    assert.match(logText, /fail-closed/)
    assert.ok(!logText.includes('contact@hdhderma.com'))
  })

  await t.test('production without a client IP header fails closed instead of sharing a user-agent bucket', async () => {
    resetFake()
    fake.headers = {}
    ;(process.env as Record<string, string | undefined>).NODE_ENV = 'production'
    await assert.rejects(
      () => limiter.limitPasswordResetRequests('contact@hdhderma.com'),
      /Unable to determine the client IP/
    )
    assert.equal(fake.calls.length, 0)
  })
})
