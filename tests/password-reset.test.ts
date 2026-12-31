/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { test } from 'node:test'
import bcrypt from 'bcryptjs'

type StubRegistry = Record<
  string,
  { id: string; previous: NodeModule | undefined }
>

function installStubs(
  stubs: StubRegistry
): (path: string, exports: unknown) => void {
  return (path, exports) => {
    const id = require.resolve(path)
    const previous = require.cache[id]
    require.cache[id] = { id, filename: id, loaded: true, exports } as NodeModule
    stubs[path] = { id, previous }
  }
}

test('password reset actions', async (t) => {
  const stubs: StubRegistry = {}
  const stub = installStubs(stubs)
  t.after(() => {
    for (const entry of Object.values(stubs)) {
      if (entry.previous) require.cache[entry.id] = entry.previous
      else delete require.cache[entry.id]
    }
  })

  // ---- Stateful fakes -------------------------------------------------------
  const state = {
    user: null as Record<string, any> | null,
    findOneCalls: [] as any[],
    updateCalls: [] as any[],
    resetCalls: [] as any[],
    connectCalls: 0,
    connectError: null as Error | null,
    updateError: null as Error | null,
    updateMatched: 1,
    updateDelayMs: 0,
    resetError: null as Error | null,
    emails: [] as any[],
    emailError: null as Error | null,
    requestRateCalls: [] as string[],
    confirmRateCalls: 0,
    requestRateError: null as Error | null,
    confirmRateError: null as Error | null,
    logs: [] as any[][],
    events: [] as string[],
  }

  function snapshot(user: Record<string, any> | null) {
    if (!user) return null
    return {
      ...user,
      passwordResetExpires:
        user.passwordResetExpires instanceof Date
          ? new Date(user.passwordResetExpires)
          : user.passwordResetExpires,
    }
  }

  function resetState(overrides: Partial<typeof state> = {}) {
    state.user = {
      _id: '6b3282ca0575e3a4f6ea29d0',
      name: 'QA Password Reset',
      email: 'contact@hdhderma.com',
      emailVerified: new Date(),
      password: bcrypt.hashSync('Initial-Pass-1!', 4),
      role: 'user',
      tokenVersion: 0,
      pendingEmail: null,
      pendingEmailToken: null,
      pendingEmailExpires: null,
      passwordResetToken: null,
      passwordResetExpires: null,
      passwordChangedAt: null,
    }
    state.findOneCalls = []
    state.updateCalls = []
    state.resetCalls = []
    state.connectCalls = 0
    state.connectError = null
    state.updateError = null
    state.updateMatched = 1
    state.updateDelayMs = 0
    state.resetError = null
    state.emails = []
    state.emailError = null
    state.requestRateCalls = []
    state.confirmRateCalls = 0
    state.requestRateError = null
    state.confirmRateError = null
    state.logs = []
    state.events = []
    Object.assign(state, overrides)
    if (overrides.user !== undefined) state.user = overrides.user
  }

  const fakeUser = {
    findOne(filter: any) {
      state.events.push('findOne')
      const call: any = { filter, collation: null, select: null }
      state.findOneCalls.push(call)
      const query = {
        collation(options: any) {
          call.collation = options
          return query
        },
        select(fields: any) {
          call.select = fields
          return query
        },
        then(onFulfilled: any, onRejected: any) {
          const emailMatches =
            !!state.user &&
            String(state.user.email).toLowerCase() ===
              String(filter.email).toLowerCase()
          return Promise.resolve(
            emailMatches ? snapshot(state.user) : null
          ).then(onFulfilled, onRejected)
        },
      }
      return query
    },
    async updateOne(filter: any, update: any) {
      state.events.push('updateOne')
      state.updateCalls.push({ filter, update })
      if (state.updateDelayMs)
        await new Promise((resolve) => setTimeout(resolve, state.updateDelayMs))
      if (state.updateError) throw state.updateError
      if (state.updateMatched === 0)
        return { matchedCount: 0, modifiedCount: 0 }
      if (state.user) {
        for (const [key, value] of Object.entries(update.$set ?? {})) {
          state.user[key] = value
        }
      }
      return { matchedCount: 1, modifiedCount: 1 }
    },
    async findOneAndUpdate(filter: any, update: any, options: any) {
      state.events.push('findOneAndUpdate')
      state.resetCalls.push({ filter, update, options })
      if (state.resetError) throw state.resetError
      const user = state.user
      if (!user) return null
      if (filter.passwordResetToken !== user.passwordResetToken) return null
      const minExpiry = filter.passwordResetExpires?.$gt
      if (
        minExpiry &&
        !(
          user.passwordResetExpires &&
          new Date(user.passwordResetExpires).getTime() >
            new Date(minExpiry).getTime()
        )
      ) {
        return null
      }
      for (const [key, value] of Object.entries(update.$set ?? {})) {
        user[key] = value
      }
      for (const [key, value] of Object.entries(update.$inc ?? {})) {
        user[key] = (user[key] ?? 0) + Number(value)
      }
      for (const key of Object.keys(update.$unset ?? {})) delete user[key]
      return snapshot(user)
    },
  }

  stub('../lib/db', {
    connectToDatabase: async () => {
      state.events.push('connect')
      state.connectCalls += 1
      if (state.connectError) throw state.connectError
    },
  })
  stub('../lib/db/models/user.model', {
    __esModule: true,
    default: fakeUser,
  })
  stub('../auth', {
    auth: async () => null,
    signIn: async () => undefined,
    signOut: async () => ({ redirect: '/' }),
  })
  stub('../lib/actions/setting.actions', {
    getSetting: async () => ({}),
  })
  stub('../lib/logger', {
    logger: {
      info: (...args: any[]) => state.logs.push(args),
      warn: (...args: any[]) => state.logs.push(args),
      error: (...args: any[]) => state.logs.push(args),
    },
  })
  stub('../emails', {
    sendPasswordResetEmail: async (props: any) => {
      state.events.push('email')
      state.emails.push(props)
      if (state.emailError) throw state.emailError
    },
    sendVerificationEmail: async () => undefined,
  })
  stub('../lib/rate-limit', {
    limitAuthActionsByIP: async () => undefined,
    checkAndSetEmailRateLimit: async () => undefined,
    incrementIPEmailTokenAttempt: async () => undefined,
    resetIPAttempt: async () => undefined,
    limitPasswordResetRequests: async (email: string) => {
      state.events.push('rate-request')
      state.requestRateCalls.push(email)
      if (state.requestRateError) throw state.requestRateError
    },
    limitPasswordResetConfirm: async () => {
      state.events.push('rate-confirm')
      state.confirmRateCalls += 1
      if (state.confirmRateError) throw state.confirmRateError
    },
  })
  stub('../lib/utils-serverOnly', { revalidateAllLocales: async () => undefined })
  stub('../lib/audit', { logAdminAudit: async () => undefined })
  stub('../lib/action-message', {
    actionMessage: async (key: string) => key,
  })
  stub('next/navigation', {
    redirect: () => {
      throw new Error('NEXT_REDIRECT')
    },
  })

  const previousSiteUrl = process.env.NEXT_PUBLIC_SITE_URL
  process.env.NEXT_PUBLIC_SITE_URL = 'https://beta.hdhderma.com'
  t.after(() => {
    if (previousSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL
    else process.env.NEXT_PUBLIC_SITE_URL = previousSiteUrl
  })

  const actions = await import('../lib/actions/user.actions')

  await t.test(
    'request: existing account saves a hashed token, 30-minute expiry and beta link',
    async () => {
      resetState()
      const res = await actions.requestPasswordReset({
        email: '  Contact@HDHDerma.COM  ',
      })
      assert.equal(res.success, true)
      assert.equal(res.message, 'action_ResetLinkGeneric')
      assert.deepEqual(state.requestRateCalls, ['contact@hdhderma.com'])
      assert.equal(state.events[0], 'rate-request')
      assert.ok(state.events.indexOf('connect') > 0)
      assert.equal(state.findOneCalls.length, 1)
      assert.deepEqual(state.findOneCalls[0].filter, {
        email: 'contact@hdhderma.com',
      })
      assert.deepEqual(state.findOneCalls[0].collation, {
        locale: 'en',
        strength: 2,
      })
      assert.equal(state.findOneCalls[0].select, 'name email')
      assert.equal(state.updateCalls.length, 1)
      assert.deepEqual(state.updateCalls[0].filter, {
        _id: state.user!._id,
        email: 'contact@hdhderma.com',
      })
      const stored = state.updateCalls[0].update.$set
      assert.match(stored.passwordResetToken, /^[0-9a-f]{64}$/)
      const expires = new Date(stored.passwordResetExpires).getTime()
      const now = Date.now()
      assert.ok(expires > now + 29 * 60 * 1000)
      assert.ok(expires <= now + 30 * 60 * 1000 + 5000)
      assert.equal(state.emails.length, 1)
      assert.equal(state.emails[0].email, 'contact@hdhderma.com')
      assert.equal(state.emails[0].name, 'QA Password Reset')
      const link = new URL(state.emails[0].resetLink)
      assert.equal(link.origin, 'https://beta.hdhderma.com')
      assert.equal(link.pathname, '/reset-password')
      const token = link.searchParams.get('token')
      assert.match(token ?? '', /^[0-9a-f]{64}$/)
      assert.equal(
        crypto.createHash('sha256').update(token!).digest('hex'),
        stored.passwordResetToken
      )
      assert.notEqual(token, stored.passwordResetToken)
      assert.equal(state.logs.length, 0)
    }
  )

  await t.test(
    'request: nonexistent account is enumeration-safe and sends nothing',
    async () => {
      resetState({ user: null })
      const res = await actions.requestPasswordReset({
        email: 'Nobody@HDHDerma.invalid',
      })
      assert.equal(res.success, true)
      assert.equal(res.message, 'action_ResetLinkGeneric')
      assert.deepEqual(state.requestRateCalls, ['nobody@hdhderma.invalid'])
      assert.equal(state.updateCalls.length, 0)
      assert.equal(state.emails.length, 0)
    }
  )

  await t.test(
    'request: invalid and blank emails are rejected before rate limiting or DB',
    async () => {
      for (const email of ['not-an-email', '   ', 'a@b', '']) {
        resetState()
        const res = await actions.requestPasswordReset({ email })
        assert.equal(res.success, false)
        assert.equal(state.requestRateCalls.length, 0)
        assert.equal(state.connectCalls, 0)
        assert.equal(state.emails.length, 0)
      }
    }
  )

  await t.test(
    'request: stored mixed-case email is matched case-insensitively and updated safely',
    async () => {
      resetState()
      state.user!.email = 'Contact@HDHDerma.com'
      const res = await actions.requestPasswordReset({
        email: 'contact@hdhderma.com',
      })
      assert.equal(res.success, true)
      assert.deepEqual(state.findOneCalls[0].filter, {
        email: 'contact@hdhderma.com',
      })
      assert.deepEqual(state.updateCalls[0].filter, {
        _id: state.user!._id,
        email: 'Contact@HDHDerma.com',
      })
      assert.equal(state.emails[0].email, 'Contact@HDHDerma.com')
    }
  )

  await t.test(
    'request: MongoDB update failure returns a generic error and sends no email',
    async () => {
      resetState()
      state.updateError = Object.assign(
        new Error('MongoNetworkError: socket hang up'),
        { name: 'MongoNetworkError' }
      )
      const res = await actions.requestPasswordReset({
        email: 'contact@hdhderma.com',
      })
      assert.equal(res.success, false)
      assert.equal(res.message, 'Something went wrong. Please try again.')
      assert.equal(state.emails.length, 0)
      assert.ok(state.logs.length >= 1)
    }
  )

  await t.test(
    'request: an unmatched update returns the generic success without email',
    async () => {
      resetState()
      state.updateMatched = 0
      const res = await actions.requestPasswordReset({
        email: 'contact@hdhderma.com',
      })
      assert.equal(res.success, true)
      assert.equal(res.message, 'action_ResetLinkGeneric')
      assert.equal(state.updateCalls.length, 1)
      assert.equal(state.emails.length, 0)
    }
  )

  await t.test(
    'request: email provider rejection/timeout stays generic and logs only a safe error name',
    async () => {
      resetState()
      state.emailError = Object.assign(
        new Error('timeout sending to contact@hdhderma.com'),
        { name: 'TimeoutError' }
      )
      const res = await actions.requestPasswordReset({
        email: 'contact@hdhderma.com',
      })
      assert.equal(res.success, true)
      assert.equal(res.message, 'action_ResetLinkGeneric')
      assert.equal(state.updateCalls.length, 1)
      assert.equal(state.emails.length, 1)
      assert.deepEqual(
        state.logs.find((entry) => entry[0] === 'Password reset email failed:'),
        ['Password reset email failed:', 'TimeoutError']
      )
      const serialized = JSON.stringify(state.logs)
      assert.ok(!serialized.includes('contact@hdhderma.com'))
      assert.ok(!serialized.includes('timeout sending'))
    }
  )

  await t.test(
    'request: Redis unavailability fails closed before DB and email',
    async () => {
      resetState()
      state.requestRateError = new Error(
        'Rate limiting is temporarily unavailable. Please try again shortly.'
      )
      const res = await actions.requestPasswordReset({
        email: 'contact@hdhderma.com',
      })
      assert.equal(res.success, false)
      assert.match(res.message ?? '', /Rate limiting is temporarily unavailable/)
      assert.equal(state.connectCalls, 0)
      assert.equal(state.updateCalls.length, 0)
      assert.equal(state.emails.length, 0)
    }
  )

  await t.test(
    'request: concurrent requests keep token and expiry paired; only the latest token works',
    async () => {
      resetState()
      state.updateDelayMs = 5
      const [first, second] = await Promise.all([
        actions.requestPasswordReset({ email: 'contact@hdhderma.com' }),
        actions.requestPasswordReset({ email: 'contact@hdhderma.com' }),
      ])
      assert.equal(first.success, true)
      assert.equal(second.success, true)
      assert.equal(state.emails.length, 2)
      const tokens = state.emails.map((entry) =>
        new URL(entry.resetLink).searchParams.get('token')!
      )
      assert.notEqual(tokens[0], tokens[1])
      const storedHash = state.user!.passwordResetToken
      assert.match(storedHash, /^[0-9a-f]{64}$/)
      assert.ok(
        state.user!.passwordResetExpires instanceof Date &&
          state.user!.passwordResetExpires.getTime() > Date.now()
      )
      const latestToken = tokens.find(
        (token) =>
          crypto.createHash('sha256').update(token).digest('hex') === storedHash
      )
      const oldToken = tokens.find((token) => token !== latestToken)
      assert.ok(latestToken && oldToken)
      state.updateDelayMs = 0
      const newPassword = 'Concurrent-New-2@'
      const consumed = await actions.resetPassword({
        token: latestToken!,
        newPassword,
        confirmPassword: newPassword,
      })
      assert.equal(consumed.success, true)
      const stale = await actions.resetPassword({
        token: oldToken!,
        newPassword: 'Stale-Token-New-3#',
        confirmPassword: 'Stale-Token-New-3#',
      })
      assert.equal(stale.success, false)
      assert.equal(stale.message, 'action_ResetLinkInvalid')
    }
  )

  await t.test(
    'reset: password policy and confirmation mismatch are rejected before limiter/DB',
    async () => {
      resetState()
      const weak = await actions.resetPassword({
        token: 'a'.repeat(64),
        newPassword: 'weak',
        confirmPassword: 'weak',
      })
      assert.equal(weak.success, false)
      assert.match(weak.message ?? '', /Password must be at least 8 characters/)

      const mismatch = await actions.resetPassword({
        token: 'a'.repeat(64),
        newPassword: 'Valid-Password-1!',
        confirmPassword: 'Different-Password-2@',
      })
      assert.equal(mismatch.success, false)
      assert.match(mismatch.message ?? '', /Passwords don't match/)
      assert.equal(state.confirmRateCalls, 0)
      assert.equal(state.resetCalls.length, 0)
    }
  )

  await t.test(
    'reset: valid token hashes the new password, clears state, increments tokenVersion and is single-use',
    async () => {
      resetState()
      const token = '1'.repeat(64)
      const hashedToken = crypto.createHash('sha256').update(token).digest('hex')
      state.user!.passwordResetToken = hashedToken
      state.user!.passwordResetExpires = new Date(Date.now() + 60_000)
      state.user!.pendingEmail = 'stale@example.invalid'
      state.user!.pendingEmailToken = 'stale'
      state.user!.pendingEmailExpires = new Date(Date.now() + 60_000)
      const oldPassword = 'Initial-Pass-1!'
      const newPassword = 'Brand-New-Pass-2@'
      const res = await actions.resetPassword({
        token,
        newPassword,
        confirmPassword: newPassword,
      })
      assert.equal(res.success, true)
      assert.equal(res.message, 'action_PasswordResetSuccess')
      assert.equal(state.confirmRateCalls, 1)
      assert.equal(state.resetCalls.length, 1)
      assert.equal(
        await bcrypt.compare(newPassword, state.user!.password),
        true
      )
      assert.equal(
        await bcrypt.compare(oldPassword, state.user!.password),
        false
      )
      assert.equal(state.user!.tokenVersion, 1)
      assert.ok(state.user!.passwordChangedAt instanceof Date)
      assert.ok(!state.user!.passwordResetToken)
      assert.ok(!state.user!.passwordResetExpires)
      assert.ok(!state.user!.pendingEmail)
      assert.ok(!state.user!.pendingEmailToken)
      assert.ok(!state.user!.pendingEmailExpires)

      const reused = await actions.resetPassword({
        token,
        newPassword: 'Reuse-Attempt-3#',
        confirmPassword: 'Reuse-Attempt-3#',
      })
      assert.equal(reused.success, false)
      assert.equal(reused.message, 'action_ResetLinkInvalid')
      assert.equal(
        await bcrypt.compare(newPassword, state.user!.password),
        true
      )
    }
  )

  await t.test(
    'reset: expired, missing and invalid tokens are rejected',
    async () => {
      const token = '2'.repeat(64)
      const hashedToken = crypto.createHash('sha256').update(token).digest('hex')
      resetState()
      state.user!.passwordResetToken = hashedToken
      state.user!.passwordResetExpires = new Date(Date.now() - 1000)
      const expired = await actions.resetPassword({
        token,
        newPassword: 'Expired-Token-1!',
        confirmPassword: 'Expired-Token-1!',
      })
      assert.equal(expired.success, false)
      assert.equal(expired.message, 'action_ResetLinkInvalid')

      resetState()
      const missing = await actions.resetPassword({
        token,
        newPassword: 'Missing-Token-1!',
        confirmPassword: 'Missing-Token-1!',
      })
      assert.equal(missing.success, false)

      resetState()
      state.user!.passwordResetToken = hashedToken
      state.user!.passwordResetExpires = new Date(Date.now() + 60_000)
      const invalid = await actions.resetPassword({
        token: '3'.repeat(64),
        newPassword: 'Invalid-Token-1!',
        confirmPassword: 'Invalid-Token-1!',
      })
      assert.equal(invalid.success, false)
      assert.equal(
        await bcrypt.compare('Initial-Pass-1!', state.user!.password),
        true
      )
    }
  )

  await t.test(
    'reset: Redis confirm limiter outage fails closed and leaves the token unconsumed',
    async () => {
      resetState()
      const token = '4'.repeat(64)
      state.user!.passwordResetToken = crypto
        .createHash('sha256')
        .update(token)
        .digest('hex')
      state.user!.passwordResetExpires = new Date(Date.now() + 60_000)
      state.confirmRateError = new Error(
        'Rate limiting is temporarily unavailable. Please try again shortly.'
      )
      const res = await actions.resetPassword({
        token,
        newPassword: 'Blocked-By-Limiter-1!',
        confirmPassword: 'Blocked-By-Limiter-1!',
      })
      assert.equal(res.success, false)
      assert.match(res.message ?? '', /Rate limiting is temporarily unavailable/)
      assert.equal(state.resetCalls.length, 0)
      assert.equal(
        await bcrypt.compare('Initial-Pass-1!', state.user!.password),
        true
      )
    }
  )

  await t.test(
    'reset: MongoDB update failure returns an error instead of success',
    async () => {
      resetState()
      const token = '5'.repeat(64)
      state.user!.passwordResetToken = crypto
        .createHash('sha256')
        .update(token)
        .digest('hex')
      state.user!.passwordResetExpires = new Date(Date.now() + 60_000)
      state.resetError = Object.assign(
        new Error('MongoNetworkError: socket hang up'),
        { name: 'MongoNetworkError' }
      )
      const res = await actions.resetPassword({
        token,
        newPassword: 'Db-Failure-New-1!',
        confirmPassword: 'Db-Failure-New-1!',
      })
      assert.equal(res.success, false)
      assert.equal(res.message, 'Something went wrong. Please try again.')
      assert.equal(
        await bcrypt.compare('Initial-Pass-1!', state.user!.password),
        true
      )
    }
  )
})
