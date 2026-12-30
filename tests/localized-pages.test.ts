import assert from 'node:assert/strict'
import { test } from 'node:test'

import { getLocalizedWebPage } from '../lib/localized-pages'

const seededShipping = {
  title: 'Shipping',
  slug: 'shipping',
  content:
    '## Shipping Policy\n\nNaqaa Elseha Est.\n\n## Delivery Areas\n\nWe deliver.\n\n## Order Tracking\n\nTrack it.',
}

test('localized pages: Arabic renders shipped legal pages in Arabic', () => {
  const result = getLocalizedWebPage('ar', seededShipping)
  assert.equal(result.title, 'الشحن')
  assert.match(result.content, /سياسة الشحن/)
  assert.match(result.content, /مناطق التوصيل/)
  assert.match(result.content, /مؤسسة نقاء الصحة/)
})

test('localized pages: English and custom pages keep database content', () => {
  assert.deepEqual(getLocalizedWebPage('en-US', seededShipping), {
    title: seededShipping.title,
    content: seededShipping.content,
  })
  const custom = {
    title: 'Shipping',
    slug: 'shipping',
    content: '## Custom Shipping\n\nOur own custom copy.',
  }
  assert.deepEqual(getLocalizedWebPage('ar', custom), {
    title: custom.title,
    content: custom.content,
  })
  const customPage = {
    title: 'Shipping',
    slug: 'custom-help',
    content: '## Delivery Areas\n\nContact us for help.',
  }
  assert.deepEqual(getLocalizedWebPage('ar', customPage), {
    title: customPage.title,
    content: customPage.content,
  })
})
