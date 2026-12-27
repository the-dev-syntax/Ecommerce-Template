import assert from 'node:assert/strict'
import { test } from 'node:test'

import productionData, {
  productionAdminTemplate,
  productionProductTemplate,
  productionWebPageTemplate,
  validateProductionData,
} from '../lib/production-data'

// Replace every placeholder so the fixture resembles a filled production file.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function fill(value: any): any {
  if (typeof value === 'string' && /TODO:|REPLACE_WITH/.test(value))
    return 'Ready'
  if (Array.isArray(value)) return value.map(fill)
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) value[key] = fill(value[key])
    return value
  }
  return value
}

function readyData() {
  const admin = fill(structuredClone(productionAdminTemplate))
  admin.email = 'admin@example.com'
  admin.password = '$2b$12$abcdefghijklmnopqrstuv'
  admin.emailVerified = new Date()
  admin.address.phone = '+966512345678'

  const product = fill(structuredClone(productionProductTemplate))
  product.slug = 'real-product'
  product.price = 10
  product.images = ['/images/real.jpg']
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  product.variants = product.variants.map((variant: any, index: number) => ({
    ...variant,
    sku: `SKU-${index + 1}`,
    price: 10,
    image: '/images/real.jpg',
  }))

  const page = fill(structuredClone(productionWebPageTemplate))
  page.slug = 'about-us'

  return {
    ...structuredClone(productionData),
    settings: fill(structuredClone(productionData.settings)),
    users: [admin],
    products: [product],
    webPages: [page],
  }
}

test('production data: the shipped production data is complete', () => {
  const problems = validateProductionData(productionData)
  assert.deepEqual(problems, [])
})

test('production data: a filled file passes the readiness guard', () => {
  assert.deepEqual(validateProductionData(readyData()), [])
})

test('production data: perishable products carry an expiry date', () => {
  const byName = new Map(
    productionData.products.map((product) => [product.name, product])
  )
  const expected: Record<string, string> = {
    'HDH Whitening Cream 75ml': '2028-06-30T23:59:59.999Z',
    'HDH Cleanser': '2028-09-30T23:59:59.999Z',
    'HDH Repair': '2028-12-31T23:59:59.999Z',
    'Essential Vital Omega-3 Fish Oil 1000mg': '2028-09-30T23:59:59.999Z',
    'Essential Vital Magnesium Glycinate': '2028-12-31T23:59:59.999Z',
    'Essential Vital Multivitamin Gummies': '2028-03-31T23:59:59.999Z',
  }
  for (const [name, iso] of Object.entries(expected)) {
    assert.equal(byName.get(name)?.expiryDate?.toISOString(), iso, name)
  }
  assert.equal(byName.get('Essential Vital Gift Card')?.expiryDate, null)
})

test('production data: duplicate slugs and missing base currency are rejected', () => {
  const data = readyData()
  data.products.push({ ...data.products[0] })
  data.settings[0].availableCurrencies = [
    { ...data.settings[0].availableCurrencies[0], isBase: false },
  ]

  const problems = validateProductionData(data)
  assert.ok(problems.some((problem) => problem.includes('slug is duplicated')))
  assert.ok(problems.some((problem) => problem.includes('base currency')))
})
