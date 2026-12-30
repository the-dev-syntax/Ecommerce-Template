import { isCatalogWebp } from '../lib/catalog-image'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('product prices separate decimals and only advertise genuine savings', async (t) => {
  const key = require.resolve('next-intl')
  const original = require.cache[key]
  const globalReact = Object.getOwnPropertyDescriptor(globalThis, 'React')
  Object.defineProperty(globalThis, 'React', {
    configurable: true,
    value: React,
  })
  require.cache[key] = {
    loaded: true,
    exports: {
      useTranslations: () => (id: string) => id,
      useLocale: () => 'en',
    },
  } as NodeModule
  t.after(() => {
    if (original) require.cache[key] = original
    else delete require.cache[key]
    if (globalReact) Object.defineProperty(globalThis, 'React', globalReact)
    else Reflect.deleteProperty(globalThis, 'React')
  })
  const { default: Price } =
    await import('../components/shared/product/product-price')
  const render = (listPrice: number) =>
    renderToStaticMarkup(
      React.createElement(Price, {
        price: 12.5,
        listPrice,
        convert: false,
        isDeal: true,
        currencyCode: 'SAR',
      })
    )
  for (const list of [0, 10, 12.5]) {
    const html = render(list)
    assert.doesNotMatch(html, /%|line-through/)
    assert.match(html.replace(/<[^>]+>/g, ''), /12\.50|١٢٫٥٠/)
  }
  assert.match(render(25), /50%/)
})

test('compressed local catalog images bypass resizing without changing external or uploaded images', () => {
  assert.equal(isCatalogWebp('/images/naqaa/123.webp'), true)
  assert.equal(isCatalogWebp('/images/naqaa/logo/hero.webp'), false)
  assert.equal(isCatalogWebp('https://example.com/images/naqaa/123.webp'), false)
  assert.equal(isCatalogWebp('/images/naqaa/123.jpg'), false)
})
