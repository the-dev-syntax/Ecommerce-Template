import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  isRetryableEmailError,
  withEmailRetry,
} from '../lib/email-retry'

test('email retry: transient and rate-limit failures are retryable', () => {
  assert.equal(isRetryableEmailError({ statusCode: 429 }), true)
  assert.equal(isRetryableEmailError({ statusCode: 503 }), true)
  assert.equal(isRetryableEmailError({ statusCode: 408 }), true)
  assert.equal(isRetryableEmailError(new Error('fetch failed')), true)
  assert.equal(isRetryableEmailError(new Error('socket hang up')), true)
})

test('email retry: validation/auth failures are not retried', () => {
  assert.equal(isRetryableEmailError({ statusCode: 422 }), false)
  assert.equal(isRetryableEmailError({ statusCode: 401 }), false)
  assert.equal(
    isRetryableEmailError({
      name: 'validation_error',
      message: 'Invalid from address',
    }),
    false
  )
})

test('email retry: retries a transient Resend error then succeeds', async () => {
  let calls = 0
  const delays: number[] = []
  const { result, attempts } = await withEmailRetry(
    async () => {
      calls += 1
      if (calls < 3) {
        return {
          error: { statusCode: 429, message: 'Too many requests' },
        }
      }
      return { data: { id: 'email-1' }, error: null }
    },
    {
      attempts: 3,
      baseDelayMs: 10,
      sleep: async (ms) => {
        delays.push(ms)
      },
    }
  )
  assert.equal(attempts, 3)
  assert.deepEqual(result.data, { id: 'email-1' })
  assert.deepEqual(delays, [10, 20])
})

test('email retry: gives up after the attempt cap and surfaces the error', async () => {
  let calls = 0
  await assert.rejects(
    () =>
      withEmailRetry(
        async () => {
          calls += 1
          return { error: { statusCode: 503, message: 'Service unavailable' } }
        },
        { attempts: 2, baseDelayMs: 1, sleep: async () => {} }
      ),
    /Service unavailable/
  )
  assert.equal(calls, 2)
})

test('email retry: non-retryable errors fail on the first attempt', async () => {
  let calls = 0
  await assert.rejects(
    () =>
      withEmailRetry(
        async () => {
          calls += 1
          return {
            error: { statusCode: 422, message: 'validation failed' },
          }
        },
        { attempts: 3, sleep: async () => {} }
      ),
    /validation failed/
  )
  assert.equal(calls, 1)
})
