import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  getEnabledPaymentMethods,
  getPaymentProviderById,
  isPaymentProvider,
  isPaymentProviderDisabled,
  paymentProviders,
} from '../lib/payments'

describe('payment provider registry', () => {
  it('matches providers by stored payment-method name', () => {
    assert.equal(isPaymentProvider('Moyasar', 'moyasar'), true)
    assert.equal(isPaymentProvider('Cash On Delivery', 'cod'), true)
    assert.equal(isPaymentProvider('Stripe', 'paypal'), false)
  })

  it('exposes refund and webhook capabilities', () => {
    assert.equal(getPaymentProviderById('moyasar')?.supportsRefunds, true)
    assert.equal(getPaymentProviderById('cod')?.supportsRefunds, false)
    assert.equal(
      getPaymentProviderById('moyasar')?.webhookPath,
      '/api/webhooks/moyasar'
    )
  })

  it('filters disabled COD and unknown methods', () => {
    const methods = [
      { name: 'Cash On Delivery' },
      { name: 'Custom Manual' },
    ]
    assert.deepEqual(
      getEnabledPaymentMethods(methods, { cashOnDelivery: false }),
      []
    )
    assert.deepEqual(
      getEnabledPaymentMethods(methods, { cashOnDelivery: true }),
      [{ name: 'Cash On Delivery' }]
    )
  })

  it('never offers Stripe or PayPal even when server keys exist', () => {
    const keys = [
      'MONGODB_URI',
      'AUTH_SECRET',
      'MOYASAR_SECRET_KEY',
      'MOYASAR_PUBLISHABLE_KEY',
      'STRIPE_SECRET_KEY',
      'PAYPAL_CLIENT_ID',
      'PAYPAL_APP_SECRET',
    ] as const
    const previous = Object.fromEntries(
      keys.map((key) => [key, process.env[key]])
    )
    Object.assign(process.env, {
      MONGODB_URI: 'mongodb://localhost:27017/test',
      AUTH_SECRET: 'test-secret',
      MOYASAR_SECRET_KEY: 'sk_test_dummy',
      MOYASAR_PUBLISHABLE_KEY: 'pk_test_dummy',
      STRIPE_SECRET_KEY: 'sk_test_dummy',
      PAYPAL_CLIENT_ID: 'dummy',
      PAYPAL_APP_SECRET: 'dummy',
    })
    try {
      const methods = [
        { name: 'Moyasar' },
        { name: 'Stripe' },
        { name: 'PayPal' },
      ]
      assert.equal(isPaymentProviderDisabled('Stripe'), true)
      assert.equal(isPaymentProviderDisabled('PayPal'), true)
      assert.deepEqual(getEnabledPaymentMethods(methods), [{ name: 'Moyasar' }])
    } finally {
      for (const key of keys) {
        const value = previous[key]
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
      }
    }
  })

  it('registers a test-only mock provider', () => {
    assert.ok(paymentProviders.some((provider) => provider.id === 'mock'))
  })
})
