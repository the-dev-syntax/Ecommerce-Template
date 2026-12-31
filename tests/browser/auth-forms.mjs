import assert from 'node:assert/strict'
import {
  attachNetworkLog,
  evaluate,
  fillAutofillStyle,
  launchBrowser,
  pressEnter,
  waitFor,
} from './cdp.mjs'

const baseUrl = (process.env.AUTH_BROWSER_BASE_URL || 'https://beta.hdhderma.com').replace(/\/$/, '')
const markers = [
  'synthetic-auth-browser',
  'SyntheticPass-Marker',
  'SyntheticConfirm-Marker',
]
const containsMarker = (value) =>
  markers.some((marker) => String(value).toLowerCase().includes(marker.toLowerCase()))

const publicForms = [
  {
    name: 'forgot-password',
    path: '/forgot-password',
    fields: [['input[name="email"]', 'synthetic-auth-browser@example.invalid']],
    focus: 'input[name="email"]',
  },
  {
    name: 'reset-password',
    path: '/reset-password?token=' + 'a'.repeat(64),
    fields: [
      ['input[name="newPassword"]', 'SyntheticPass-Marker-1!'],
      ['input[name="confirmPassword"]', 'SyntheticConfirm-Marker-2@'],
    ],
    focus: 'input[name="newPassword"]',
  },
  {
    name: 'sign-in',
    path: '/sign-in',
    fields: [
      ['input[name="email"]', 'synthetic-auth-browser@example.invalid'],
      ['input[name="password"]', 'SyntheticPass-Marker-1!'],
    ],
    focus: 'input[name="password"]',
  },
  {
    name: 'sign-up',
    path: '/sign-up',
    fields: [
      ['input[name="name"]', 'Synthetic Marker'],
      ['input[name="email"]', 'synthetic-auth-browser@example.invalid'],
      ['input[name="password"]', 'SyntheticPass-Marker-1!'],
      ['input[name="confirmPassword"]', 'SyntheticConfirm-Marker-2@'],
    ],
    focus: 'input[name="email"]',
  },
]

const results = []
const browser = await launchBrowser({ headless: true })
try {
  // 1. Delayed JS initialization: mouse click, Enter, repeated Enter, desktop/mobile.
  for (const form of publicForms) {
    const page = await browser.newPage()
    const log = []
    attachNetworkLog(page, log)
    await page.send('Network.setCacheDisabled', { cacheDisabled: true })
    let pausedChunks = 0
    page.on('Fetch.requestPaused', (p) => {
      if (/\/_next\/static\/chunks\/.*\.js/.test(p.request.url)) pausedChunks++
      else page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {})
    })
    await page.send('Fetch.enable', {
      patterns: [{ urlPattern: '*', resourceType: 'Script', requestStage: 'Request' }],
    })
    await page.send('Page.navigate', { url: baseUrl + form.path })
    await waitFor(
      page,
      `Boolean(document.querySelector('form')) && ${JSON.stringify(
        form.fields.map((f) => f[0])
      )}.every(s => Boolean(document.querySelector(s)))`,
      25000
    )
    for (const [selector, value] of form.fields) {
      await fillAutofillStyle(page, selector, value)
    }
    const pre = JSON.parse(
      await evaluate(
        page,
        `JSON.stringify({
          inert: document.querySelector('form').hasAttribute('inert'),
          buttonType: document.querySelector('form button[type="submit"], form button[type="button"]:not([role="checkbox"])')?.type,
          buttonDisabled: document.querySelector('form button[type="submit"], form button[type="button"]:not([role="checkbox"])')?.disabled
        })`
      )
    )
    assert.deepEqual(
      pre,
      { inert: true, buttonType: 'button', buttonDisabled: true },
      `${form.name} pre-hydration guard missing`
    )
    const mark = log.length
    await evaluate(
      page,
      `document.querySelector('form button[type="submit"], form button[type="button"]:not([role="checkbox"])').click()`
    )
    await evaluate(page, `document.querySelector(${JSON.stringify(form.focus)}).focus()`)
    for (let i = 0; i < 4; i++) await pressEnter(page)
    await new Promise((r) => setTimeout(r, 900))
    const since = log.slice(mark)
    const documentNavs = since.filter((e) => e.event === 'request' && e.type === 'Document')
    const actionPosts = since.filter(
      (e) => e.event === 'request' && e.method === 'POST' && e.nextAction
    )
    const href = await evaluate(page, `location.href`)
    assert.equal(documentNavs.length, 0, `${form.name} navigated before hydration`)
    assert.equal(actionPosts.length, 0, `${form.name} ran an action before hydration`)
    assert.ok(!containsMarker(href), `${form.name} leaked a marker into the URL`)
    assert.ok(
      !documentNavs.some((entry) => containsMarker(entry.rawUrl)),
      `${form.name} sent a marker in a document request`
    )
    results.push({
      test: 'pre-hydration-delayed-js',
      form: form.name,
      passed: true,
      pausedChunks,
      documentNavigations: 0,
      actionPosts: 0,
    })
    await browser.closePage(page)
  }

  // Mobile keyboard-equivalent pre-hydration Enter on forgot-password.
  {
    const page = await browser.newPage()
    const log = []
    attachNetworkLog(page, log)
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    })
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true })
    await page.send('Emulation.setUserAgentOverride', {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    })
    let pausedChunks = 0
    page.on('Fetch.requestPaused', (p) => {
      if (/\/_next\/static\/chunks\/.*\.js/.test(p.request.url)) pausedChunks++
      else page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {})
    })
    await page.send('Fetch.enable', {
      patterns: [{ urlPattern: '*', resourceType: 'Script', requestStage: 'Request' }],
    })
    await page.send('Page.navigate', { url: baseUrl + '/forgot-password' })
    await waitFor(page, `Boolean(document.querySelector('input[name="email"]'))`, 25000)
    await fillAutofillStyle(
      page,
      'input[name="email"]',
      'synthetic-auth-browser@example.invalid'
    )
    const mark = log.length
    await evaluate(page, `document.querySelector('input[name="email"]').focus()`)
    await pressEnter(page)
    await new Promise((r) => setTimeout(r, 800))
    const navs = log
      .slice(mark)
      .filter((e) => e.event === 'request' && e.type === 'Document')
    const href = await evaluate(page, `location.href`)
    assert.equal(navs.length, 0, 'mobile pre-hydration Enter submitted the form')
    assert.ok(!containsMarker(href), 'mobile pre-hydration Enter leaked email')
    results.push({
      test: 'pre-hydration-mobile-enter',
      form: 'forgot-password',
      passed: true,
      pausedChunks,
    })
    await browser.closePage(page)
  }

  // 2. JavaScript completely disabled: DOM/Input based interaction.
  for (const form of publicForms) {
    const page = await browser.newPage()
    const log = []
    attachNetworkLog(page, log)
    await page.send('Emulation.setScriptExecutionDisabled', { value: true })
    await page.send('DOM.enable')
    await page.send('Page.navigate', { url: baseUrl + form.path })
    const getNode = async (selector) => {
      const { root } = await page.send('DOM.getDocument', { depth: 0 })
      const { nodeId } = await page.send('DOM.querySelector', {
        nodeId: root.nodeId,
        selector,
      })
      return nodeId
    }
    let nodeId = 0
    const deadline = Date.now() + 20000
    while (!nodeId && Date.now() < deadline) {
      nodeId = await getNode(form.fields[0][0]).catch(() => 0)
      if (!nodeId) await new Promise((r) => setTimeout(r, 200))
    }
    assert.ok(nodeId, `${form.name} did not render with JS disabled`)
    await new Promise((r) => setTimeout(r, 600))
    const mark = log.length
    const box = await page
      .send('DOM.getBoxModel', { nodeId })
      .then(({ model }) => {
        const q = model.content
        return { x: (q[0] + q[4]) / 2, y: (q[1] + q[5]) / 2 }
      })
      .catch(() => null)
    if (box) {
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
    }
    await page.send('DOM.focus', { nodeId }).catch(() => {})
    await page.send('Input.insertText', { text: 'synthetic-auth-browser@example.invalid' })
    await page.send('Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    })
    await page.send('Input.dispatchKeyEvent', {
      type: 'char',
      key: 'Enter',
      code: 'Enter',
      text: '\r',
      unmodifiedText: '\r',
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    })
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    })
    const buttonNode = await getNode(
      'form button[type="submit"], form button[type="button"]:not([role="checkbox"])'
    ).catch(() => 0)
    if (buttonNode) {
      const bbox = await page
        .send('DOM.getBoxModel', { nodeId: buttonNode })
        .then(({ model }) => {
          const q = model.content
          return { x: (q[0] + q[4]) / 2, y: (q[1] + q[5]) / 2 }
        })
        .catch(() => null)
      if (bbox) {
        await page.send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x: bbox.x,
          y: bbox.y,
          button: 'left',
          clickCount: 1,
        })
        await page.send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x: bbox.x,
          y: bbox.y,
          button: 'left',
          clickCount: 1,
        })
      }
    }
    await new Promise((r) => setTimeout(r, 900))
    const since = log.slice(mark)
    const navs = since.filter((e) => e.event === 'request' && e.type === 'Document')
    assert.equal(navs.length, 0, `${form.name} submitted with JS disabled`)
    assert.ok(
      !navs.some((entry) => containsMarker(entry.rawUrl)),
      `${form.name} leaked data with JS disabled`
    )
    results.push({
      test: 'js-disabled',
      form: form.name,
      passed: true,
      documentNavigations: 0,
    })
    await browser.closePage(page)
  }

  // 3. Hydrated keyboard submission (server action intercepted before network).
  {
    const page = await browser.newPage()
    const log = []
    attachNetworkLog(page, log)
    await page.send('Page.navigate', { url: baseUrl + '/forgot-password' })
    await waitFor(
      page,
      `(() => {
        const el = document.querySelector('input[name="email"]')
        const btn = document.querySelector('form button')
        return el && Object.keys(el).some(k => k.startsWith('__reactProps$')) && !document.querySelector('form').hasAttribute('inert') && btn?.type === 'submit' && !btn.disabled
      })()`,
      25000
    )
    // Invalid email via autofill-style input + keyboard Enter -> client validation.
    await fillAutofillStyle(page, 'input[name="email"]', 'not-an-email')
    const invalidMark = log.length
    await evaluate(page, `document.querySelector('input[name="email"]').focus()`)
    await pressEnter(page)
    await new Promise((r) => setTimeout(r, 800))
    const invalidState = JSON.parse(
      await evaluate(
        page,
        `JSON.stringify({
          valid: document.querySelector('input[name="email"]').validity.valid,
          message: document.querySelector('input[name="email"]').validationMessage
        })`
      )
    )
    assert.equal(invalidState.valid, false)
    assert.ok(invalidState.message.length > 0)
    assert.equal(
      log
        .slice(invalidMark)
        .filter((e) => e.event === 'request' && e.method === 'POST' && e.nextAction)
        .length,
      0
    )

    // Valid synthetic email with the server action request failed at browser side.
    await fillAutofillStyle(
      page,
      'input[name="email"]',
      'synthetic-auth-browser@example.invalid'
    )
    let intercepted = 0
    let failedActions = 0
    page.on('Fetch.requestPaused', (p) => {
      const method = p.request.method
      const headers = p.request.headers || {}
      if (method === 'POST' && (headers['Next-Action'] || headers['next-action'])) {
        intercepted++
        page.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'Failed' }).catch(() => {})
      } else {
        page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {})
      }
    })
    await page.send('Fetch.enable', {
      patterns: [{ urlPattern: baseUrl + '/forgot-password*', requestStage: 'Request' }],
    })
    const mark = log.length
    await evaluate(page, `document.querySelector('input[name="email"]').focus()`)
    await pressEnter(page)
    await waitFor(
      page,
      `/Something went wrong|error|try again/i.test(document.body.innerText)`,
      10000,
      200
    ).catch(() => {})
    await new Promise((r) => setTimeout(r, 600))
    failedActions = log
      .slice(mark)
      .filter((e) => e.event === 'failed').length
    assert.equal(intercepted, 1, 'hydrated Enter should invoke one server action')
    assert.ok(failedActions >= 1, 'intercepted server action should fail at network layer')
    const afterText = await evaluate(page, `document.body.innerText`)
    assert.match(afterText, /Something went wrong/i)
    assert.match(afterText, /Please try again/i)
    assert.ok(
      !log.slice(mark).some((e) => e.event === 'request' && e.type === 'Document'),
      'hydrated keyboard submit must not navigate'
    )
    results.push({
      test: 'hydrated-keyboard-autofill-network-failure',
      form: 'forgot-password',
      passed: true,
      interceptedActions: intercepted,
      failedActions,
    })
    await browser.closePage(page)
  }

  // 4. Hydrated rapid double-click: one action only (also intercepted).
  {
    const page = await browser.newPage()
    const log = []
    attachNetworkLog(page, log)
    await page.send('Page.navigate', { url: baseUrl + '/forgot-password' })
    await waitFor(
      page,
      `(() => {
        const el = document.querySelector('input[name="email"]')
        const btn = document.querySelector('form button')
        return el && Object.keys(el).some(k => k.startsWith('__reactProps$')) && !document.querySelector('form').hasAttribute('inert') && btn?.type === 'submit' && !btn.disabled
      })()`,
      25000
    )
    await fillAutofillStyle(
      page,
      'input[name="email"]',
      'synthetic-auth-browser@example.invalid'
    )
    let intercepted = 0
    page.on('Fetch.requestPaused', (p) => {
      const method = p.request.method
      const headers = p.request.headers || {}
      if (method === 'POST' && (headers['Next-Action'] || headers['next-action'])) {
        intercepted++
        page.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'Failed' }).catch(() => {})
      } else {
        page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {})
      }
    })
    await page.send('Fetch.enable', {
      patterns: [{ urlPattern: baseUrl + '/forgot-password*', requestStage: 'Request' }],
    })
    await evaluate(
      page,
      `(() => {
        const btn = document.querySelector('form button')
        btn.click()
        btn.click()
        return true
      })()`
    )
    await waitFor(
      page,
      `/Something went wrong|error|try again/i.test(document.body.innerText)`,
      10000,
      200
    ).catch(() => {})
    await new Promise((r) => setTimeout(r, 500))
    assert.equal(intercepted, 1, 'rapid double-click must produce one action')
    results.push({
      test: 'hydrated-rapid-double-click',
      form: 'forgot-password',
      passed: true,
      interceptedActions: intercepted,
    })
    await browser.closePage(page)
  }

  // 5. Other public forms: after hydration inert is removed and controls work.
  for (const form of publicForms) {
    if (form.name === 'forgot-password') continue
    const page = await browser.newPage()
    await page.send('Page.navigate', { url: baseUrl + form.path })
    await waitFor(
      page,
      `(() => {
        const el = document.querySelector(${JSON.stringify(form.fields[0][0])})
        const btn = document.querySelector('form button[type="submit"], form button[type="button"]:not([role="checkbox"])')
        return el && Object.keys(el).some(k => k.startsWith('__reactProps$')) && !document.querySelector('form').hasAttribute('inert') && btn?.type === 'submit' && !btn.disabled
      })()`,
      25000
    )
    for (const [selector, value] of form.fields) {
      assert.equal(await fillAutofillStyle(page, selector, value), true)
    }
    const values = JSON.parse(
      await evaluate(
        page,
        `JSON.stringify(${JSON.stringify(form.fields)}.map(([sel]) => document.querySelector(sel).value))`
      )
    )
    assert.ok(values.every((value) => value.length > 0))
    results.push({
      test: 'hydrated-inert-removed-autofill-style',
      form: form.name,
      passed: true,
    })
    await browser.closePage(page)
  }

  console.log(JSON.stringify({ baseUrl, results }, null, 2))
} catch (error) {
  console.error(
    JSON.stringify(
      {
        baseUrl,
        results,
        failure: String(error instanceof Error ? error.message : error),
      },
      null,
      2
    )
  )
  process.exitCode = 1
} finally {
  await browser.close()
}
