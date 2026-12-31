import assert from 'node:assert/strict'
import http from 'node:http'
import { test } from 'node:test'

import {
  attachNetworkLog,
  evaluate,
  fillAutofillStyle,
  findBrowser,
  launchBrowser,
  pressEnter,
  waitFor,
} from './browser/cdp.mjs'

const html = `<!doctype html>
<html>
  <head><meta charset="utf-8"><title>Auth fixture</title></head>
  <body>
    <form id="auth" inert method="get">
      <input name="email" type="email" autocomplete="username" />
      <input name="password" type="password" autocomplete="current-password" />
      <button type="button" disabled>Submit</button>
    </form>
  </body>
</html>`

test(
  'inert form guard blocks pre-hydration mouse/Enter submission and restores normal use after hydration',
  { skip: !findBrowser() },
  async () => {
    const requests: string[] = []
    const server = http.createServer((req, res) => {
      requests.push(req.url || '/')
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(html)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const url = `http://127.0.0.1:${address.port}/auth`
    const browser = await launchBrowser({ headless: true })
    try {
      const page = await browser.newPage()
      const log: unknown[] = []
      attachNetworkLog(page, log)
      await page.send('Page.navigate', { url })
      await waitFor(
        page,
        `Boolean(document.querySelector('form') && document.querySelector('input[name="email"]'))`
      )
      const before = await evaluate(
        page,
        `JSON.stringify({
          inert: document.querySelector('form').hasAttribute('inert'),
          buttonType: document.querySelector('button').type,
          buttonDisabled: document.querySelector('button').disabled
        })`
      )
      assert.deepEqual(JSON.parse(before), {
        inert: true,
        buttonType: 'button',
        buttonDisabled: true,
      })

      const markerEmail = 'fixture-marker@example.invalid'
      const markerPassword = 'Fixture-Password-Marker-1!'
      await fillAutofillStyle(page, 'input[name="email"]', markerEmail)
      await fillAutofillStyle(page, 'input[name="password"]', markerPassword)
      await evaluate(page, `document.querySelector('input[name="email"]').focus()`)
      assert.equal(
        await evaluate(page, `document.activeElement?.getAttribute('name')`),
        null,
        'inert input must not receive focus before hydration'
      )
      const authRequests = () =>
        requests.filter((entry) => entry.startsWith('/auth'))
      await pressEnter(page)
      await new Promise((r) => setTimeout(r, 400))
      assert.equal(await evaluate(page, `location.href`), url)
      assert.equal(
        authRequests().length,
        1,
        'Enter must not trigger a request while inert'
      )

      const box = JSON.parse(
        await evaluate(
          page,
          `(() => {
            const b = document.querySelector('button')
            const r = b.getBoundingClientRect()
            return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
          })()`
        )
      )
      await page.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: box.x,
        y: box.y,
        button: 'left',
        clickCount: 1,
      })
      await page.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: box.x,
        y: box.y,
        button: 'left',
        clickCount: 1,
      })
      await new Promise((r) => setTimeout(r, 400))
      assert.equal(
        authRequests().length,
        1,
        'disabled button must not submit while inert'
      )
      assert.ok(!requests.some((entry) => entry.includes('marker')))
      assert.ok(!String(await evaluate(page, `location.href`)).includes('marker'))

      // Simulate hydration: remove inert and attach the client submit handler.
      await evaluate(
        page,
        `(() => {
          const form = document.querySelector('form')
          const button = document.querySelector('button')
          form.removeAttribute('inert')
          button.type = 'submit'
          button.disabled = false
          window.__submits = 0
          form.addEventListener('submit', (event) => {
            event.preventDefault()
            window.__submits += 1
          })
          return true
        })()`
      )
      await evaluate(page, `document.querySelector('input[name="email"]').focus()`)
      await pressEnter(page)
      await evaluate(page, `document.querySelector('button').click()`)
      await new Promise((r) => setTimeout(r, 300))
      assert.equal(await evaluate(page, `window.__submits`), 2)
      assert.equal(await evaluate(page, `location.href`), url)
      assert.ok(!String(await evaluate(page, `location.href`)).includes('marker'))
    } finally {
      await browser.close()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }
)
