import * as actions from './actions.js'
import { autoConnect } from './auto.js'
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const PREFIX = '/android-adb'
const MAX_BODY = 64 * 1024

function findFfmpeg() {
  const configured = typeof process.env.FFMPEG_PATH === 'string' ? process.env.FFMPEG_PATH.trim() : ''
  const candidates = []
  if (configured) candidates.push(configured)
  const root = 'D:\\DSH\\work\\ffmpeg'
  candidates.push(join(root, 'ffmpeg.exe'))
  try {
    for (const name of readdirSync(root)) candidates.push(join(root, name, 'bin', 'ffmpeg.exe'))
  } catch { /* ffmpeg is optional */ }
  for (const path of candidates) {
    try {
      if (existsSync(path) && statSync(path).isFile()) return path
    } catch { /* try the next candidate */ }
  }
  return ''
}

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
  // dsh answers route admission through `connection.admit` (its earlier
  // `requestRejection` hook was removed in 0.2.2). Ask the host for a verdict on
  // every request as well, so this fence is explicit and stays with the handler.
  let connection = null
  try {
    if (typeof ctx?.get === 'function') connection = ctx.get('connection') ?? null
    if (!connection && ctx?.connection) connection = ctx.connection
  } catch { connection = null }
  const hostAdmit = connection && typeof connection.admit === 'function'
    ? (headers) => connection.admit({ headers })
    : null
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
      auth: 'required',
      path,
      handler: async (req, res) => {
        if (!isTrustedRequest(req)) { sendJson(res, 403, { ok: false, error: 'forbidden' }); return }
        if (hostAdmit) {
          let verdict = null
          try { verdict = hostAdmit(req.headers) } catch { verdict = null }
          if (verdict && verdict.rejection) {
            sendJson(res, verdict.rejection, { ok: false, error: verdict.rejection === 403 ? 'forbidden' : 'unauthorized' })
            return
          }
        }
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
  const registerStream = (label, path, handler) => {
    const route = {
      name: `android-adb-${label}`,
      kind: 'exact',
      auth: 'required',
      path,
      handler: async (req, res) => {
        if (!isTrustedRequest(req)) { sendJson(res, 403, { ok: false, error: 'forbidden' }); return }
        if (hostAdmit) {
          let verdict = null
          try { verdict = hostAdmit(req.headers) } catch { verdict = null }
          if (verdict && verdict.rejection) {
            sendJson(res, verdict.rejection, { ok: false, error: verdict.rejection === 403 ? 'forbidden' : 'unauthorized' })
            return
          }
        }
        if (req.method !== 'GET') { sendJson(res, 405, { ok: false, error: 'method not allowed' }); return }
        try {
          await handler(req, res)
        } catch (error) {
          if (!res.headersSent) sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
          else res.destroy()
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
  registerStream('stream', `${PREFIX}/stream.mjpg`, async (req, res) => {
    const serial = query(req).get('serial') || store.selected
    if (!serial) { sendJson(res, 409, { ok: false, error: 'no device selected' }); return }
    const ffmpeg = findFfmpeg()
    if (!ffmpeg) { sendJson(res, 503, { ok: false, error: 'ffmpeg not found; set FFMPEG_PATH or install ffmpeg' }); return }
    res.writeHead(200, {
      'content-type': 'multipart/x-mixed-replace; boundary=frame',
      'cache-control': 'no-store, no-cache, must-revalidate',
      'pragma': 'no-cache',
      'connection': 'keep-alive',
      'x-accel-buffering': 'no',
    })
    res.flushHeaders?.()
    let closed = false
    const adb = spawn(store.adbPath, ['-s', serial, 'exec-out', 'screenrecord', '--output-format=h264', '--time-limit', '3600', '--bit-rate', '8M', '--size', '720x1560', '-'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    const ff = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-fflags', 'nobuffer', '-flags', 'low_delay', '-analyzeduration', '0', '-probesize', '32', '-f', 'h264', '-i', 'pipe:0', '-an', '-vf', 'scale=540:-2,setpts=N/(20*TB)', '-pix_fmt', 'yuvj420p', '-strict', 'unofficial', '-fps_mode', 'vfr', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-q:v', '6', 'pipe:1'], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    const close = () => {
      if (closed) return
      closed = true
      try { adb.kill() } catch { /* already gone */ }
      try { ff.kill() } catch { /* already gone */ }
      if (!res.writableEnded) { try { res.end() } catch { /* already gone */ } }
    }
    req.on('close', close)
    res.on('close', close)
    adb.on('error', (error) => { console.error('[android-adb stream] adb error', error); close() })
    ff.on('error', (error) => { console.error('[android-adb stream] ffmpeg error', error); close() })
    adb.stderr.on('data', (chunk) => console.error('[android-adb stream] adb:', String(chunk).trim()))
    ff.stderr.on('data', (chunk) => console.error('[android-adb stream] ffmpeg:', String(chunk).trim()))
    adb.stdout.on('error', () => {})
    ff.stdin.on('error', () => {})
    adb.stdout.pipe(ff.stdin)
    let pending = Buffer.alloc(0)
    ff.stdout.on('data', (chunk) => {
      if (closed) return
      pending = Buffer.concat([pending, chunk])
      while (pending.length >= 4) {
        const start = pending.indexOf(Buffer.from([0xff, 0xd8]))
        if (start < 0) { pending = pending.subarray(Math.max(0, pending.length - 1)); break }
        const end = pending.indexOf(Buffer.from([0xff, 0xd9]), start + 2)
        if (end < 0) { pending = pending.subarray(start); break }
        const jpeg = pending.subarray(start, end + 2)
        res.write(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpeg.length}\r\n\r\n`)
        res.write(jpeg)
        res.write('\r\n')
        pending = pending.subarray(end + 2)
      }
      if (pending.length > 2 * 1024 * 1024) pending = pending.subarray(pending.length - 2)
    })
    ff.on('close', close)
    adb.on('close', () => { try { ff.stdin.end() } catch { /* ffmpeg already gone */ } })
  })
  registerOne('action', 'POST', `${PREFIX}/action`, async (req, res) => {
    const body = await readJsonBody(req)
    const result = await handleAction(store, body)
    sendJson(res, 200, result)
  })
  return disposers
}
