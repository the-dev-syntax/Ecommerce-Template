import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import {
  assertBetaEmailRecipient,
  assertBetaSenderSettings,
  assertValidBetaConfig,
  listBetaConfigErrors,
  normalizeResendApiKey,
  validateBetaMongoUri,
  validateBetaRedisConfig,
  validateBetaResendKey,
  validateBetaSiteUrl,
  validateNoLiveBetaIntegrations,
} from '../lib/beta-guard'
import { betaConfig, getDeploymentProfile, isBetaDeployment } from '../lib/deployment-profile'
import { assertMongoDatabaseName } from '../lib/mongo-uri'
import { stageBetaDeploy } from '../scripts/deploy-beta'

const validBetaEnv: Record<string, string> = {
  DEPLOY_TARGET: 'beta',
  NEXT_PUBLIC_DEPLOY_TARGET: 'beta',
  NEXT_PUBLIC_SITE_URL: betaConfig.siteOrigin,
  NEXT_PUBLIC_BASE_URL: betaConfig.siteOrigin + '/',
  TRUSTED_IP_HEADER: 'x-nf-client-connection-ip',
  MONGODB_URI: `mongodb+srv://synthetic:secret@${betaConfig.mongoHost}/test?retryWrites=true&w=majority`,
  AUTH_SECRET: 's'.repeat(64),
  UPSTASH_REDIS_REST_URL: `https://${betaConfig.redisHost}`,
  UPSTASH_REDIS_REST_TOKEN: 'r'.repeat(32),
  RESEND_API_KEY: 're_synthetic_beta_key_1234567890',
}

test('beta deployment profile is explicit, fail-safe and independent of NODE_ENV', () => {
  assert.equal(
    getDeploymentProfile({ NEXT_PUBLIC_DEPLOY_TARGET: 'beta', NODE_ENV: 'production' }),
    'beta'
  )
  assert.equal(
    getDeploymentProfile({
      NEXT_PUBLIC_SITE_URL: betaConfig.siteOrigin,
      NODE_ENV: 'production',
    }),
    'beta'
  )
  assert.equal(
    getDeploymentProfile({ NETLIFY_SITE_ID: betaConfig.netlifySiteId }),
    'beta'
  )
  assert.equal(getDeploymentProfile({ NODE_ENV: 'production' }), 'production')
  assert.equal(
    getDeploymentProfile({ NEXT_PUBLIC_DEPLOY_TARGET: 'production' }),
    'production'
  )
  assert.throws(
    () =>
      getDeploymentProfile({
        DEPLOY_TARGET: 'beta',
        NEXT_PUBLIC_DEPLOY_TARGET: 'production',
      }),
    /Conflicting deployment target/
  )
  assert.throws(
    () => getDeploymentProfile({ DEPLOY_TARGET: 'staging' }),
    /Invalid deployment target/
  )
  assert.equal(
    isBetaDeployment({ NEXT_PUBLIC_DEPLOY_TARGET: 'production' }),
    false
  )
})

test('beta Mongo guard rejects unsafe targets using synthetic URIs', () => {
  const badUris = [
    `mongodb+srv://u:p@${betaConfig.mongoHost}/pharmacyproduction`,
    `mongodb+srv://u:p@${betaConfig.mongoHost}/`,
    `mongodb+srv://u:p@${betaConfig.mongoHost}/other_database`,
    `mongodb+srv://u:p@${betaConfig.mongoHost}/test/extra`,
    'mongodb+srv://u:p@cluster0.example.mongodb.net/test',
    'mongodb://localhost:27017/test',
    'not-a-uri',
    '',
  ]
  for (const uri of badUris) {
    assert.throws(() => validateBetaMongoUri(uri), /Beta/)
  }
  assert.deepEqual(validateBetaMongoUri(validBetaEnv.MONGODB_URI), {
    host: betaConfig.mongoHost,
    database: 'test',
  })
  assert.equal(
    assertMongoDatabaseName(validBetaEnv.MONGODB_URI, true),
    'test'
  )
  // Production profile keeps its existing explicit-database behavior.
  assert.equal(
    assertMongoDatabaseName(
      'mongodb+srv://u:p@cluster0.w8tguoc.mongodb.net/pharmacyproduction',
      false
    ),
    'pharmacyproduction'
  )
})

test('beta site URL and required configuration are strictly validated', () => {
  for (const env of [
    {},
    { ...validBetaEnv, NEXT_PUBLIC_SITE_URL: 'https://www.hdhderma.com' },
    { ...validBetaEnv, NEXT_PUBLIC_SITE_URL: 'http://beta.hdhderma.com' },
    { ...validBetaEnv, NEXT_PUBLIC_SITE_URL: 'https://beta.hdhderma.com/path' },
    { ...validBetaEnv, NEXT_PUBLIC_SITE_URL: 'https://user:pass@beta.hdhderma.com' },
    { ...validBetaEnv, NEXT_PUBLIC_BASE_URL: 'https://www.hdhderma.com/' },
    { ...validBetaEnv, TRUSTED_IP_HEADER: 'x-forwarded-for' },
    { ...validBetaEnv, MONGODB_URI: '' },
    { ...validBetaEnv, AUTH_SECRET: 'short' },
    { ...validBetaEnv, UPSTASH_REDIS_REST_TOKEN: '' },
    { ...validBetaEnv, RESEND_API_KEY: '' },
    { ...validBetaEnv, ZATCA_ENV: 'production' },
    { ...validBetaEnv, CRON_SECRET: 'scheduler-secret' },
  ]) {
    assert.ok(listBetaConfigErrors(env).length > 0)
    assert.throws(() => assertValidBetaConfig(env))
  }
  assert.equal(validateBetaSiteUrl(validBetaEnv), betaConfig.siteOrigin)
  assert.deepEqual(listBetaConfigErrors(validBetaEnv), [])
  assert.doesNotThrow(() => assertValidBetaConfig(validBetaEnv))
})

test('beta Redis guard rejects production, malformed and weak configurations', () => {
  assert.deepEqual(validateBetaRedisConfig(validBetaEnv), {
    url: `https://${betaConfig.redisHost}`,
    token: 'r'.repeat(32),
  })
  for (const env of [
    { ...validBetaEnv, UPSTASH_REDIS_REST_URL: 'https://cosmic-oarfish-157692.upstash.io' },
    { ...validBetaEnv, UPSTASH_REDIS_REST_URL: 'http://touching-seasnail-239297.upstash.io' },
    { ...validBetaEnv, UPSTASH_REDIS_REST_URL: `https://${betaConfig.redisHost}/extra` },
    { ...validBetaEnv, UPSTASH_REDIS_REST_URL: 'not-a-url' },
    { ...validBetaEnv, UPSTASH_REDIS_REST_TOKEN: '' },
    { ...validBetaEnv, UPSTASH_REDIS_REST_TOKEN: 'short' },
    { ...validBetaEnv, UPSTASH_REDIS_REST_TOKEN: 'Bearer abcdefghijklmnopqrstuvwx' },
    { ...validBetaEnv, UPSTASH_REDIS_REST_TOKEN: 'token with spaces 1234567890' },
  ]) {
    assert.throws(() => validateBetaRedisConfig(env), /Beta Redis/)
  }
})

test('beta Resend key and sender/recipient guards isolate email delivery', () => {
  assert.equal(
    normalizeResendApiKey(' RESEND_API_KEY="Bearer re_abc123456789012345" '),
    're_abc123456789012345'
  )
  assert.equal(
    validateBetaResendKey(validBetaEnv),
    're_synthetic_beta_key_1234567890'
  )
  assert.equal(
    validateBetaResendKey({ RESEND_API_KEY: '"re_key_1234567890123456"' }),
    're_key_1234567890123456'
  )
  for (const key of ['', 'short', 'has spaces 1234567890123456', 're_key_"bad_123456789012']) {
    assert.throws(
      () => validateBetaResendKey({ RESEND_API_KEY: key }),
      /Beta RESEND_API_KEY/
    )
  }
  assert.equal(assertBetaEmailRecipient('CONTACT@hdhderma.com'), betaConfig.testEmail)
  assert.throws(
    () => assertBetaEmailRecipient('real.customer@example.com'),
    /restricted to the test mailbox/
  )
  assert.throws(
    () => assertBetaEmailRecipient(['contact@hdhderma.com', 'other@example.com']),
    /restricted to the test mailbox/
  )
  assert.doesNotThrow(() =>
    assertBetaSenderSettings('contact@hdhderma.com', 'contact@hdhderma.com')
  )
  assert.throws(
    () => assertBetaSenderSettings('support@example.com', 'contact@hdhderma.com'),
    /sender\/reply-to/
  )
  assert.throws(
    () => assertBetaSenderSettings('contact@hdhderma.com', 'other@example.com'),
    /sender\/reply-to/
  )
})

test('beta rejects live payment/ZATCA/scheduler integrations but allows test values', () => {
  assert.doesNotThrow(() => validateNoLiveBetaIntegrations({}))
  assert.doesNotThrow(() =>
    validateNoLiveBetaIntegrations({
      ZATCA_ENV: 'sandbox',
      STRIPE_SECRET_KEY: 'sk_test_123',
      MOYASAR_SECRET_KEY: 'sk_test_123',
      PAYPAL_API_URL: 'https://api-m.sandbox.paypal.com',
    })
  )
  for (const env of [
    { ZATCA_ENV: 'production' },
    { STRIPE_SECRET_KEY: 'sk_live_123' },
    { STRIPE_SECRET_KEY: 'rk_live_123' },
    { MOYASAR_SECRET_KEY: 'sk_live_123' },
    { PAYPAL_API_URL: 'https://api-m.paypal.com' },
    { CRON_SECRET: 'live-scheduler-secret' },
  ]) {
    assert.throws(() => validateNoLiveBetaIntegrations(env))
  }
})

test('beta guard script fails closed on invalid env and passes on valid synthetic env', () => {
  const baseEnv = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([key]) =>
        /^(path|systemroot|windir|temp|tmp|tmpdir|home|userprofile|localappdata|pathext|comspec)$/i.test(
          key
        )
      )
    ),
    NODE_ENV: 'test',
  } as NodeJS.ProcessEnv
  const validOutput = execFileSync(
    process.execPath,
    ['--import', 'tsx', 'scripts/beta-guard.ts'],
    {
      cwd: process.cwd(),
      env: { ...baseEnv, ...validBetaEnv },
      encoding: 'utf8',
    }
  )
  assert.match(validOutput, /Beta deployment configuration guard passed/)
  assert.throws(
    () =>
      execFileSync(process.execPath, ['--import', 'tsx', 'scripts/beta-guard.ts'], {
        cwd: process.cwd(),
        env: {
          ...baseEnv,
          ...validBetaEnv,
          MONGODB_URI: `mongodb+srv://u:p@${betaConfig.mongoHost}/pharmacyproduction`,
        } as NodeJS.ProcessEnv,
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    (error: unknown) => {
      const failure = error as { status?: number; stderr?: string | Buffer }
      assert.equal(failure.status, 1)
      assert.match(String(failure.stderr), /Beta deployment guard failed/)
      assert.ok(!String(failure.stderr).includes('u:p'))
      assert.ok(!String(failure.stderr).includes(betaConfig.mongoHost))
      return true
    }
  )
})

test('beta staging excludes secrets, tests and the standalone scheduler', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ev-beta-stage-test-'))
  try {
    const staged = stageBetaDeploy({ destination: dir })
    assert.ok(staged.files.length > 0)
    assert.equal(existsSync(join(dir, '.env.local')), false)
    assert.equal(existsSync(join(dir, 'ops/netlify-scheduler')), false)
    assert.equal(existsSync(join(dir, 'tests')), false)
    assert.equal(existsSync(join(dir, 'node_modules')), false)
    assert.equal(existsSync(join(dir, '.next')), false)
    assert.equal(existsSync(join(dir, 'netlify.toml')), true)
    assert.equal(existsSync(join(dir, 'scripts/beta-guard.ts')), true)
    assert.ok(!staged.files.some((file) => file === '.env.local'))
    assert.ok(!staged.files.some((file) => file.startsWith('ops/netlify-scheduler/')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
