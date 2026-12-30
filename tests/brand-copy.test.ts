import { storeCopy } from '../lib/store-identity'
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  businessStartingInfo,
  getLocalizedCopy,
  resolveSeoDescription,
} from '../lib/business-starting-info'

test('brand copy: exposes English and Arabic SEO descriptions, short bios and intros', () => {
  const { copy } = businessStartingInfo
  assert.ok(copy.seoDescription.startsWith('Shop HDH Derma skincare'))
  assert.ok(copy.seoDescriptionAr.startsWith('تسوّق منتجات HDH Derma'))
  assert.ok(copy.shortBio.startsWith('HDH Store is your trusted'))
  assert.ok(copy.shortBioAr.startsWith('HDH Store وجهتك'))
  assert.ok(copy.description.startsWith('HDH Store brings'))
  assert.ok(copy.descriptionAr.startsWith('تجمع HDH Store'))
})

test('brand copy: localizes copy for Arabic pages and keeps English elsewhere', () => {
  assert.deepEqual(getLocalizedCopy('ar'), {
    seoDescription: businessStartingInfo.copy.seoDescriptionAr,
    description: businessStartingInfo.copy.descriptionAr,
    shortBio: businessStartingInfo.copy.shortBioAr,
  })
  assert.deepEqual(getLocalizedCopy('en-US'), {
    seoDescription: businessStartingInfo.copy.seoDescription,
    description: businessStartingInfo.copy.description,
    shortBio: businessStartingInfo.copy.shortBio,
  })
  assert.equal(getLocalizedCopy('fr').seoDescription, businessStartingInfo.copy.seoDescription)
})

test('brand copy: Arabic SEO description is the default but admin overrides win', () => {
  assert.equal(
    resolveSeoDescription('ar'),
    businessStartingInfo.copy.seoDescriptionAr
  )
  assert.equal(
    resolveSeoDescription('ar', businessStartingInfo.copy.seoDescription),
    businessStartingInfo.copy.seoDescriptionAr
  )
  assert.equal(
    resolveSeoDescription('en-US', businessStartingInfo.copy.seoDescription),
    businessStartingInfo.copy.seoDescription
  )
  assert.equal(
    resolveSeoDescription('ar', 'Custom pharmacy description'),
    'Custom pharmacy description'
  )
})

test('existing pages distinguish the storefront from the legal seller', () => {
  assert.equal(storeCopy('Naqaa Elseha Pharmacy'), 'HDH Store')
  assert.equal(storeCopy('صيدلية نقاء الصحة'), 'HDH Store')
  assert.equal(storeCopy('{{appName}}', 'conditions-of-use'), 'Naqaa Elseha Est.')
  assert.equal(storeCopy('Naqaa Elseha Pharmacy ("Naqaa Elseha Pharmacy", "we")', 'privacy-policy'),
    'Naqaa Elseha Est. ("HDH Store", "we")')
  assert.equal(storeCopy('HDH Store'), 'HDH Store')
})
