import * as actions from './actions.js'
import { autoConnect } from './auto.js'

const PREFIX = '/android-adb'
const MAX_BODY = 64 * 1024

function sendJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

function sendBuffer(res, status, buffer, type = 'image/png') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'content-length': buffer.length })
  res.end(buffer)
}

function isTrustedRequest(req) {
  const host = String(req.headers.host ?? '').toLowerCase()
  if (!(host.startsWith('127.0.0.1:') || host.startsWith('localhost:') || host === '127.0.0.1' || host === 'localhost')) return false
  const site = String(req.headers['sec-fetch-site'] ?? '').toLowerCase()
  if (site === 'cross-site') return false
  const origin = String(req.headers.origin ?? '')
  if (!origin) return true
  try {
    return new URL(origin).host.toLowerCase() === host
  } catch {
    return false
  }
}

function query(req) {
  try {
    return new URL(req.url ?? '/', 'http://localhost').searchParams
  } catch {
    return new URLSearchParams()
  }
}

async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw new Error('request body too large')
    chunks.push(chunk)
  }
  if (size === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function handleState(store) {
  await store.refreshDevices(false)
  await store.ensureVersion()
  return store.snapshot()
}

async function handleAction(store, body) {
  const action = String(body?.action ?? '')
  const args = body?.args && typeof body.args === 'object' ? body.args : {}
  const map = {
    devices: actions.listDevices,
    select: (store, args) => actions.selectDevice(store, args.serial),
    connect: actions.connectDevice,
    pair: actions.pairDevice,
    auto: (store, args) => {
      if (typeof args.enabled === 'boolean') {
        store.setAuto({ enabled: args.enabled, status: args.enabled ? 'idle' : 'disabled', lastError: '' })
        return { ok: true, auto: store.auto }
      }
      return autoConnect(store, { ...args, force: true })
    },
    wireless: actions.wirelessDevice,
    disconnect: actions.disconnectDevice,
    ui: actions.dumpUi,
    screenshot: actions.screenshot,
    tap: actions.tap,
    swipe: actions.swipe,
    text: actions.typeText,
    key: actions.pressKey,
    open_app: actions.openApp,
    shell: actions.shell,
  }
  const handler = map[action]
  if (!handler) throw new Error(`Unknown workbench action ${JSON.stringify(action)}`)
  const value = await store.run(`phone_${action}`, `工作台 ${action}`, args, args.serial, () => handler(store, args))
  return { ok: true, action, value, state: store.snapshot() }
}

export function registerRoutes(ctx, scope, store) {
  const webServer = scope?.webServer
  if (!webServer || typeof webServer.register !== 'function' || !store) return []
  const disposers = []
  let frameCache = null
  let frameInFlight = null
  let frameKey = ''
  async function currentFrame() {
    const key = store.selected ?? ''
    if (key !== frameKey) {
      frameKey = key
      frameCache = null
      frameInFlight = null
    }
    if (frameCache && Date.now() - frameCache.at < 220) return frameCache.buffer
    if (frameInFlight) return frameInFlight
    frameInFlight = (async () => {
      const { buffer } = await actions.captureFrame(store, { save: false })
      frameCache = { at: Date.now(), buffer }
      return buffer
    })().finally(() => { frameInFlight = null })
    return frameInFlight
  }
  const registerOne = (label, method, path, handler) => {
    const route = {
      name: `android-adb-${label}`,
      kind: 'exact',
      path,
      handler: async (req, res) => {
        if (!isTrustedRequest(req)) { sendJson(res, 403, { ok: false, error: 'forbidden' }); return }
        if (req.method !== method) { sendJson(res, 405, { ok: false, error: 'method not allowed' }); return }
        try {
          await handler(req, res)
        } catch (error) {
          sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
        }
      },
    }
    const register = () => webServer.register(route)
    const dispose = typeof ctx.effect === 'function' ? ctx.effect(register, `android-adb: ${route.name}`) : register()
    if (typeof dispose === 'function') disposers.push(dispose)
  }
  registerOne('state', 'GET', `${PREFIX}/state`, async (_req, res) => {
    sendJson(res, 200, await handleState(store))
  })
  registerOne('screenshot', 'GET', `${PREFIX}/screenshot`, async (req, res) => {
    const serial = query(req).get('serial') ?? undefined
    let buffer = store.lastBuffer
    if (!buffer && serial !== 'none') {
      try {
        await store.run('phone_screenshot', '工作台截图', { serial }, serial, () => actions.screenshot(store, { serial }))
        buffer = store.lastBuffer
      } catch {
        buffer = null
      }
    }
    if (!buffer) { sendJson(res, 404, { ok: false, error: 'no screenshot yet' }); return }
    sendBuffer(res, 200, buffer)
  })
  registerOne('frame', 'GET', `${PREFIX}/frame`, async (_req, res) => {
    const buffer = await currentFrame()
    sendBuffer(res, 200, buffer)
  })
  registerOne('action', 'POST', `${PREFIX}/action`, async (req, res) => {
    const body = await readJsonBody(req)
    const result = await handleAction(store, body)
    sendJson(res, 200, result)
  })
  return disposers
}