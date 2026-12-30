import assert from 'node:assert/strict'
import { test } from 'node:test'

import { defaultSetting } from '../lib/default-settings'
import {
  migrateLegacySettings,
  migrateLegacyWebPage,
} from '../lib/brand-migration'
import { businessStartingInfo } from '../lib/business-starting-info'
import {
  LEGAL_NAME,
  LEGAL_NAME_AR,
  STORE_NAME,
} from '../lib/store-identity'

test('brand migration: updates legacy settings once and is idempotent', () => {
  const legacy = structuredClone(defaultSetting)
  legacy.site.name = 'Naqaa Elseha Pharmacy'
  legacy.site.description = 'Naqaa Elseha Pharmacy brings skincare.'
  legacy.site.copyright = '2026, Naqaa Elseha Pharmacy. All rights reserved.'
  legacy.site.author = 'Naqaa Elseha Pharmacy'
  legacy.site.slogan = 'Naqaa Elseha Pharmacy care.'
  legacy.site.keywords = 'Naqaa Elseha Pharmacy, skincare'
  legacy.seo.titleTemplate = '%s | Naqaa Elseha Pharmacy'
  legacy.seo.defaultDescription = 'Shop at Naqaa Elseha Pharmacy'
  legacy.email.senderName = 'Naqaa Elseha Pharmacy'
  legacy.emailTemplates.receipt.heading = 'Thank you from Naqaa Elseha Pharmacy'
  legacy.seller.legalNameEn = 'Naqaa Elseha Pharmacy'
  legacy.seller.legalNameAr = 'صيدلية نقاء الصحة'
  legacy.brand.primaryColor = '#0ea5e9'
  legacy.brand.accentColor = '#159105'

  const first = migrateLegacySettings(legacy)
  assert.equal(first.changed, true)
  assert.equal(first.setting.site.name, STORE_NAME)
  assert.equal(first.setting.site.description, `${STORE_NAME} brings skincare.`)
  assert.equal(first.setting.email.senderName, STORE_NAME)
  assert.equal(
    first.setting.emailTemplates.receipt.heading,
    `Thank you from ${STORE_NAME}`
  )
  assert.equal(first.setting.seller.legalNameEn, LEGAL_NAME)
  assert.equal(first.setting.seller.legalNameAr, LEGAL_NAME_AR)
  assert.equal(
    first.setting.brand.primaryColor,
    businessStartingInfo.branding.primaryColor
  )
  assert.equal(
    first.setting.brand.accentColor,
    businessStartingInfo.branding.accentColor
  )

  const second = migrateLegacySettings(first.setting)
  assert.equal(second.changed, false)
})

test('brand migration: migrates legal pages without a runtime slug lookup', () => {
  const privacy = migrateLegacyWebPage({
    title: 'Privacy Policy',
    slug: 'privacy-policy',
    content:
      'Naqaa Elseha Pharmacy ("Naqaa Elseha Pharmacy", "we") operates the website.',
    isPublished: true,
  })
  assert.equal(privacy.changed, true)
  assert.equal(
    privacy.page.content,
    `${LEGAL_NAME} ("${STORE_NAME}", "we") operates the website.`
  )

  const conditions = migrateLegacyWebPage({
    title: 'Conditions of Use',
    slug: 'conditions-of-use',
    content:
      'By using the Naqaa Elseha Pharmacy website (https://www.hdhderma.com) and placing orders, you agree.',
    isPublished: true,
  })
  assert.equal(
    conditions.page.content,
    `${LEGAL_NAME} operates ${STORE_NAME}. By using the ${STORE_NAME} website (https://www.hdhderma.com) and placing orders, you agree.`
  )

  const shipping = migrateLegacyWebPage({
    title: 'Shipping',
    slug: 'shipping',
    content: '## Shipping Policy\n\n## Delivery Areas\n\nWe deliver.',
    isPublished: true,
  })
  assert.equal(
    shipping.page.content,
    `## Shipping Policy\n\n${LEGAL_NAME}\n\n## Delivery Areas\n\nWe deliver.`
  )
  assert.equal(migrateLegacyWebPage(shipping.page).changed, false)
})

test('brand migration: storefront copy uses HDH Store and custom pages stay intact', () => {
  const about = migrateLegacyWebPage({
    title: 'About Us',
    slug: 'about-us',
    content:
      'Welcome to **Naqaa Elseha Pharmacy** (صيدلية نقاء الصحة), your trusted destination.',
    isPublished: true,
  })
  assert.equal(
    about.page.content,
    `Welcome to **${STORE_NAME}**, your trusted destination.`
  )

  const custom = migrateLegacyWebPage({
    title: 'Custom',
    slug: 'custom-help',
    content: 'Contact us for help.',
    isPublished: true,
  })
  assert.equal(custom.changed, false)
  assert.equal(custom.page.content, 'Contact us for help.')
})
