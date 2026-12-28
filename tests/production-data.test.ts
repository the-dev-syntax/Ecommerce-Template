import assert from 'node:assert/strict'
import { test } from 'node:test'

import productionData, {
  productionAdminTemplate,
  productionProductTemplate,
  productionWebPageTemplate,
  validateProductionData,
} from '../lib/real-production-data'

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
  const problems = validateProductionData(productionData, {
    requireUsers: productionData.users.length > 0,
  })
  assert.deepEqual(problems, [])
})

test('production data: a filled file passes the readiness guard', () => {
  assert.deepEqual(validateProductionData(readyData()), [])
})

test('production data: catalogue is the Naqaa products plus the three HDH products', () => {
  assert.equal(productionData.products.length, 124)
  const byName = new Map(
    productionData.products.map((product) => [product.name, product])
  )
  const expected: Record<string, string> = {
    'HDH Whitening Cream 75ml': '2028-06-30T23:59:59.999Z',
    'HDH Cleanser': '2028-09-30T23:59:59.999Z',
    'HDH Repair': '2028-12-31T23:59:59.999Z',
  }
  for (const [name, iso] of Object.entries(expected)) {
    assert.equal(byName.get(name)?.expiryDate?.toISOString(), iso, name)
  }
  assert.deepEqual(byName.get('HDH Repair')?.images, [
    '/images/HDH-repair-nobg.png',
    '/images/HDH-repair-2.JPG',
  ])
})

test('production data: business customization is applied to settings and users', () => {
  const setting = productionData.settings[0]
  assert.equal(setting.site.name, 'Naqaa Elseha Pharmacy')
  assert.equal(setting.site.url, 'https://www.hdhderma.com')
  assert.ok(setting.site.description.startsWith('Naqaa Elseha Pharmacy brings'))
  assert.ok(setting.seo.defaultDescription.startsWith('Shop HDH Derma skincare'))
  assert.equal(setting.site.email, 'contact@hdhderma.com')
  assert.equal(setting.site.phone, '+966545082773')
  assert.equal(setting.seller.legalNameEn, 'Naqaa Elseha Pharmacy')
  assert.equal(setting.seller.street, 'Prince Bandar ibn Abdulaziz Road')
  assert.equal(
    setting.brand.logoDark,
    '/images/naqaa/logo/hdh-logo-white.svg'
  )
  assert.equal(setting.site.logo, '/images/naqaa/logo/hdh-logo-primary.svg')
  assert.equal(setting.brand.emailLogo, '/images/naqaa/logo/hdh-logo-primary.svg')
  assert.equal(setting.brand.socialLinks.length, 3)
  assert.equal(setting.features.cashOnDelivery, false)
  assert.deepEqual(setting.availablePaymentMethods, [{ name: 'Moyasar' }])
  assert.equal(setting.carousels.length, 3)

  if (productionData.users.length > 0) {
    const admins = productionData.users.filter((user) => user.role === 'admin')
    const customers = productionData.users.filter(
      (user) => user.role === 'user'
    )
    assert.equal(admins.length, 1)
    assert.ok(admins[0].email.includes('@'))
    assert.equal(customers.length, productionData.users.length - 1)
    for (const user of productionData.users) {
      const verified = user as typeof user & {
        phoneVerified?: boolean
        verifiedPhones?: { phone: string }[]
      }
      assert.ok(user.emailVerified)
      assert.equal(verified.phoneVerified, true)
      assert.equal(verified.verifiedPhones?.[0]?.phone, user.address.phone)
    }
  }
  const pages = productionData.webPages.map((page) => page.content).join('\n')
  assert.ok(!pages.includes('Essential Vital'))
  assert.ok(pages.includes('Naqaa Elseha Pharmacy'))
  assert.ok(pages.includes(setting.site.description))
  assert.ok(
    pages.includes('تجمع صيدلية نقاء الصحة بين العناية بالبشرة')
  )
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
