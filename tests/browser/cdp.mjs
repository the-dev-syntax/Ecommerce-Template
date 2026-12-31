import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter(Boolean)

export function findBrowser() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate
  }
  return null
}

export async function launchBrowser({ headless = true, userAgent } = {}) {
  const executable = findBrowser()
  if (!executable) throw new Error('NO_BROWSER')
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-auth-cdp-'))
  const args = [
    ...(headless ? ['--headless=new'] : []),
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-extensions',
    '--disable-default-apps',
    '--disable-features=Translate,MediaRouter,OptimizationHints',
    '--metrics-recording-only',
    '--mute-audio',
    '--hide-scrollbars',
    '--window-size=1280,900',
    ...(userAgent ? [`--user-agent=${userAgent}`] : []),
    'about:blank',
  ]
  const proc = spawn(executable, args, { stdio: 'ignore', windowsHide: true })
  const portFile = path.join(profile, 'DevToolsActivePort')
  const deadline = Date.now() + 20000
  while (!fs.existsSync(portFile)) {
    if (Date.now() > deadline) throw new Error('Chrome did not open DevTools port')
    await new Promise((r) => setTimeout(r, 100))
  }
  await new Promise((r) => setTimeout(r, 150))
  const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)
  const port = Number(lines[0])
  const browserPath = lines[1]
  const ws = new WebSocket(`ws://127.0.0.1:${port}${browserPath}`)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', () => reject(new Error('CDP WS connect failed')), { once: true })
  })
  let nextId = 1
  const pending = new Map()
  const listeners = new Map()
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id) {
      const p = pending.get(msg.id)
      if (!p) return
      pending.delete(msg.id)
      if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`))
      else p.resolve(msg.result)
    } else if (msg.method) {
      const keys = [
        msg.sessionId ? `${msg.sessionId}:${msg.method}` : null,
        msg.method,
      ].filter(Boolean)
      for (const key of keys) {
        for (const fn of listeners.get(key) || []) {
          try {
            fn(msg.params, msg.sessionId)
          } catch {}
        }
      }
    }
  })
  function send(method, params = {}, sessionId) {
    const id = nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id)
          reject(new Error(`${method}: timeout`))
        }
      }, 45000)
      pending.set(id, {
        method,
        resolve: (value) => {
          clearTimeout(timer)
          resolve(value)
        },
        reject: (error) => {
          clearTimeout(timer)
          reject(error)
        },
      })
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
    })
  }
  function on(method, fn, sessionId) {
    const key = sessionId ? `${sessionId}:${method}` : method
    const arr = listeners.get(key) || []
    arr.push(fn)
    listeners.set(key, arr)
    return () => listeners.set(key, (listeners.get(key) || []).filter((x) => x !== fn))
  }
  async function newPage() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
    await send('Page.enable', {}, sessionId)
    await send('Runtime.enable', {}, sessionId)
    await send('Network.enable', {}, sessionId)
    return {
      targetId,
      sessionId,
      send: (m, p) => send(m, p, sessionId),
      on: (m, fn) => on(m, fn, sessionId),
    }
  }
  async function closePage(page) {
    await send('Target.closeTarget', { targetId: page.targetId }).catch(() => {})
  }
  async function close() {
    try {
      await Promise.race([
        send('Browser.close').catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ])
    } catch {}
    try {
      ws.close()
    } catch {}
    const exited = once(proc, 'exit').catch(() => {})
    await Promise.race([exited, new Promise((r) => setTimeout(r, 3000))])
    if (proc.exitCode === null) {
      try {
        proc.kill()
      } catch {}
    }
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 2, retryDelay: 200 })
    } catch {}
  }
  return { send, on, newPage, closePage, close }
}

export async function evaluate(page, expression, { awaitPromise = true } = {}) {
  const res = await page.send('Runtime.evaluate', {
    expression,
    awaitPromise,
    returnByValue: true,
    userGesture: true,
  })
  if (res.exceptionDetails) {
    throw new Error(
      'Eval failed: ' +
        (res.exceptionDetails.exception?.description || res.exceptionDetails.text)
    )
  }
  return res.result.value
}

export async function waitFor(page, expression, timeoutMs = 20000, interval = 100) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const v = await evaluate(page, expression)
    if (v) return v
    await new Promise((r) => setTimeout(r, interval))
  }
  throw new Error('waitFor timeout: ' + expression)
}

export function sanitizeUrl(raw) {
  try {
    const u = new URL(raw)
    for (const key of [
      'token',
      'email',
      'password',
      'newPassword',
      'confirmPassword',
      'currentPassword',
      'code',
    ]) {
      if (u.searchParams.has(key)) u.searchParams.set(key, '***')
    }
    return u.origin + u.pathname + (u.search ? u.search : '')
  } catch {
    return raw
  }
}

export function attachNetworkLog(page, log) {
  page.on('Network.requestWillBeSent', (p) => {
    if (p.request.url.startsWith('data:') || p.request.url.startsWith('blob:')) return
    log.push({
      event: 'request',
      id: p.requestId,
      method: p.request.method,
      url: sanitizeUrl(p.request.url),
      rawUrl: p.request.url,
      type: p.type,
      nextAction:
        p.request.headers?.['Next-Action'] || p.request.headers?.['next-action'] || null,
    })
  })
  page.on('Network.responseReceived', (p) => {
    log.push({
      event: 'response',
      id: p.requestId,
      status: p.response.status,
      url: sanitizeUrl(p.response.url),
      type: p.type,
    })
  })
  page.on('Network.loadingFailed', (p) => {
    log.push({ event: 'failed', id: p.requestId, errorText: p.errorText })
  })
}

export async function fillAutofillStyle(page, selector, value) {
  return evaluate(
    page,
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)})
      if (!el) return false
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(el, ${JSON.stringify(value)})
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`
  )
}

export async function pressEnter(page) {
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
}
