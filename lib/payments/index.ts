import { businessStartingInfo } from '@/lib/business-starting-info'
import { isMoyasarConfigured } from '@/lib/env'

import type {
  PaymentProviderDefinition,
  PaymentProviderId,
} from './types'

export const paymentProviders: PaymentProviderDefinition[] = [
  {
    id: 'moyasar',
    name: 'Moyasar',
    label: 'Moyasar (Mada / Apple Pay / STC Pay)',
    currencies: '*',
    supportsRefunds: true,
    webhookPath: '/api/webhooks/moyasar',
    unifiedWebhookPath: '/api/webhooks/payments/moyasar',
    isConfigured: isMoyasarConfigured,
  },
  {
    id: 'stripe',
    name: 'Stripe',
    label: 'Stripe',
    currencies: '*',
    supportsRefunds: true,
    webhookPath: '/api/webhooks/stripe',
    unifiedWebhookPath: '/api/webhooks/payments/stripe',
    isConfigured: () => Boolean(process.env.STRIPE_SECRET_KEY),
  },
  {
    id: 'paypal',
    name: 'PayPal',
    label: 'PayPal',
    currencies: '*',
    supportsRefunds: true,
    isConfigured: () =>
      Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_APP_SECRET),
  },
  {
    id: 'cod',
    name: 'Cash On Delivery',
    label: 'Cash On Delivery',
    currencies: '*',
    supportsRefunds: false,
    isConfigured: () => true,
  },
  {
    id: 'mock',
    name: 'Mock Payment',
    label: 'Mock Payment (test only)',
    currencies: '*',
    supportsRefunds: true,
    webhookPath: '/api/webhooks/mock',
    unifiedWebhookPath: '/api/webhooks/payments/mock',
    isConfigured: () => process.env.NODE_ENV !== 'production',
  },
]

export function getPaymentProviderByName(
  name: string
): PaymentProviderDefinition | undefined {
  const normalized = name.trim().toLowerCase()
  return paymentProviders.find(
    (provider) =>
      provider.id === normalized || provider.name.toLowerCase() === normalized
  )
}

export function getPaymentProviderById(
  id: PaymentProviderId
): PaymentProviderDefinition | undefined {
  return paymentProviders.find((provider) => provider.id === id)
}

export function isPaymentProvider(name: string, id: PaymentProviderId) {
  return getPaymentProviderByName(name)?.id === id
}

/**
 * The method checkout should select when the cart has no stored choice.
 * Prefer the admin-configured default when it is enabled, otherwise the first
 * enabled provider.
 */
export function resolveDefaultPaymentMethod<T extends { name: string }>(
  enabled: T[],
  configured?: string
): string {
  return (
    enabled.find((method) => method.name === configured)?.name ??
    enabled[0]?.name ??
    configured ??
    ''
  )
}

const disabledPaymentProviders = new Set<string>(
  businessStartingInfo.commerce.disabledPaymentProviders
)

/** True when a provider is explicitly disabled for this storefront. */
export function isPaymentProviderDisabled(name: string): boolean {
  const provider = getPaymentProviderByName(name)
  return Boolean(provider && disabledPaymentProviders.has(provider.id))
}

export function getEnabledPaymentMethods<T extends { name: string }>(
  methods: T[],
  options: { cashOnDelivery?: boolean } = {}
): T[] {
  return methods.filter((method) => {
    const provider = getPaymentProviderByName(method.name)
    if (!provider) return false
    if (disabledPaymentProviders.has(provider.id)) return false
    if (provider.id === 'cod' && options.cashOnDelivery === false) {
      return false
    }
    return provider.isConfigured()
  })
}
