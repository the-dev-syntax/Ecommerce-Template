import assert from 'node:assert/strict'
import { test } from 'node:test'

import { businessStartingInfo } from '../lib/business-starting-info'
import { getBrandPalette, hexToHsl } from '../lib/colors'
import { STORE_NAME, STORE_WORDMARK_SUFFIX } from '../lib/store-identity'

test('brand palette: derives storefront primary colour from settings', () => {
  const palette = getBrandPalette(
    businessStartingInfo.branding.primaryColor,
    businessStartingInfo.branding.accentColor
  )
  assert.equal(
    palette.light['--primary'],
    hexToHsl(businessStartingInfo.branding.primaryColor)
  )
  assert.equal(
    palette.light['--brand-accent'],
    hexToHsl(businessStartingInfo.branding.accentColor)
  )
  assert.notEqual(palette.dark['--primary'], palette.light['--primary'])
})

test('brand palette: admin changes produce a different storefront palette', () => {
  const blue = getBrandPalette('#205d83', '#cb90a0')
  const rose = getBrandPalette('#9f1239', '#cb90a0')
  assert.notEqual(blue.light['--primary'], rose.light['--primary'])
  assert.notEqual(blue.dark['--primary'], rose.dark['--primary'])
})

test('brand palette: invalid colours fall back to the default palette', () => {
  const fallback = getBrandPalette('not-a-colour', '')
  assert.equal(fallback.light['--primary'], '203 61% 32%')
  assert.equal(fallback.light['--brand-accent'], '340 35% 39%')
})

test('store identity: wordmark suffix derives from the store name', () => {
  assert.equal(STORE_NAME, 'HDH Store')
  assert.equal(STORE_WORDMARK_SUFFIX, 'Store')
})
