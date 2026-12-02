import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { connect } from 'node:net'
import { runAdb } from './adb.js'

const AUTO_INTERVAL_MS = 15_000
const DEFAULT_SCAN_FROM = 30_000
const DEFAULT_SCAN_TO = 61_000
const STATE_PATH = join(tmpdir(), 'dsh-android-adb', 'auto.json')

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function execFileText(file, args, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { encoding: 'utf8', timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        error.message = String(stderr || stdout || error.message).trim().slice(0, 2000)
        reject(error)
        return
      }
      resolve(String(stdout))
    })
  })
}

function tailscalePath(config = {}) {
  return String(config.tailscalePath ?? (process.platform === 'win32' ? 'C:\\Program Files\\Tailscale\\tailscale.exe' : 'tailscale')).trim()
}

function loadSaved() {
  try {
    return JSON.parse(readFileSync(STATE_PATH, 'utf8'))
  } catch {
    return {}
  }
}

function saveSaved(value) {
  try {
    mkdirSync(join(tmpdir(), 'dsh-android-adb'), { recursive: true })
    writeFileSync(STATE_PATH, JSON.stringify(value))
  } catch {
    /* best effort */
  }
}

function parseTailscale(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  for (const peer of Object.values(data.Peer ?? {})) {
    if (!peer || peer.Online !== true || peer.OS !== 'android') continue
    const ip = (peer.TailscaleIPs ?? []).find((item) => /^\d+\.\d+\.\d+\.\d+$/.test(item))
    if (ip) return { host: ip, name: peer.HostName || peer.DNSName || ip }
  }
  return null
}

async function tailscalePeer(config) {
  const path = tailscalePath(config)
  try {
    const text = await execFileText(path, ['status', '--json'])
    return parseTailscale(text)
  } catch {
    return null
  }
}

function parseMdns(text) {
  const targets = []
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim()
    const match = line.match(/^(\S+)\s+(_adb(?:-tls-connect)?\._tcp)\s+(\S+):(\d+)$/)
    if (!match) continue
    const [, name, service, host, port] = match
    targets.push({ name, service, host, port: Number(port), target: `${host}:${port}` })
  }
  return targets.sort((a, b) => Number(b.service.includes('tls')) - Number(a.service.includes('tls')))
}

async function discoverMdns(store) {
  try {
    const text = await runAdb(store.adbPath, ['mdns', 'services'], { timeoutMs: 10_000 })
    return parseMdns(text)
  } catch {
    return []
  }
}

function isPortOpen(host, port, timeoutMs) {
  return new Promise((resolve) => {
    const socket = connect({ host, port })
    let settled = false
    const done = (value) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(value)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => done(true))
    socket.once('timeout', () => done(false))
    socket.once('error', () => done(false))
  })
}

async function scanPorts(host, from, to, concurrency = 128, timeoutMs = 140) {
  const open = []
  let next = from
  const worker = async () => {
    while (next <= to) {
      const port = next++
      if (port === 5555) continue
      if (await isPortOpen(host, port, timeoutMs)) open.push(port)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker))
  return open.sort((a, b) => a - b)
}

async function connectTarget(store, target) {
  try {
    await runAdb(store.adbPath, ['connect', target], { timeoutMs: 12_000 })
  } catch {
    return null
  }
  await store.refreshDevices(true)
  return store.devices.find((device) => device.serial === target && device.state === 'device') ?? null
}

function wirelessEndpoints(store, saved) {
  const endpoints = []
  const add = (host, port) => {
    if (!host || !Number.isInteger(port)) return
    const target = `${host}:${port}`
    if (!endpoints.some((item) => item.target === target)) endpoints.push({ host, port, target, source: 'known' })
  }
  for (const device of store.devices) {
    if (device.state !== 'device') continue
    const match = String(device.serial).match(/^(.+):(\d+)$/)
    if (match) add(match[1], Number(match[2]))
  }
  add(saved.host, Number(saved.port))
  return endpoints
}

async function normalize(store, device, host) {
  if (!device || !host) return device
  const match = String(device.serial).match(/^(.+):(\d+)$/)
  if (!match || Number(match[2]) === 5555) return device
  try {
    await runAdb(store.adbPath, ['tcpip', '5555'], { serial: device.serial, timeoutMs: 15_000 })
    await sleep(1000)
    const fixed = `${host}:5555`
    const connected = await connectTarget(store, fixed)
    if (connected) {
      await runAdb(store.adbPath, ['disconnect', device.serial], { timeoutMs: 10_000 }).catch(() => {})
      return connected
    }
  } catch {
    /* keep the existing random-port connection */
  }
  return device
}

export async function resolveHost(store, explicitHost) {
  const configured = String(explicitHost ?? store.config.wirelessHost ?? '').trim()
  if (configured) return { host: configured, name: configured, source: 'config' }
  const saved = loadSaved()
  const fromDevices = wirelessEndpoints(store, saved)[0]
  if (fromDevices) return { host: fromDevices.host, name: fromDevices.host, source: 'device' }
  const peer = await tailscalePeer(store.config)
  if (peer) return { ...peer, source: 'tailscale' }
  return null
}

export async function autoConnect(store, args = {}) {
  const started = Date.now()
  const force = args.force === true
  const scan = args.scan === true
  const normalizeResult = args.normalize !== false
  if (!force && store.auto && store.auto.enabled === false) {
    return { ok: false, skipped: true, reason: 'auto connect is disabled' }
  }
  if (store.auto) store.setAuto({ status: 'working', lastAttempt: new Date().toISOString(), lastError: '' })
  try {
    await store.refreshDevices(true)
    const ready = store.devices.find((device) => device.state === 'device')
    if (ready) {
      if (store.auto) store.setAuto({ status: 'ready', lastError: '', host: ready.serial.includes(':') ? ready.serial.split(':')[0] : '' })
      return { ok: true, alreadyConnected: true, device: ready, host: ready.serial.includes(':') ? ready.serial.split(':')[0] : '', port: ready.serial.includes(':') ? Number(ready.serial.split(':')[1]) : null }
    }
    const resolved = await resolveHost(store, args.host)
    if (!resolved) throw new Error('没有找到可连接的手机。先打开手机 Tailscale，或填写无线 IP:端口。')
    const host = resolved.host
    const saved = loadSaved()
    const candidates = [{ host, port: 5555, target: `${host}:5555`, source: 'fixed' }]
    for (const endpoint of wirelessEndpoints(store, saved)) {
      if (!candidates.some((item) => item.target === endpoint.target)) candidates.push(endpoint)
    }
    const mdns = await discoverMdns(store)
    for (const item of mdns) {
      if (!candidates.some((entry) => entry.target === item.target)) candidates.push({ host: item.host, port: item.port, target: item.target, source: 'mdns' })
    }
    for (const candidate of candidates) {
      const device = await connectTarget(store, candidate.target)
      if (!device) continue
      const normalized = normalizeResult ? await normalize(store, device, host) : device
      saveSaved({ host, port: Number(String(normalized.serial).split(':')[1]) || candidate.port, at: new Date().toISOString() })
      if (store.auto) store.setAuto({ status: 'ready', host, port: Number(String(normalized.serial).split(':')[1]) || candidate.port, lastSuccess: new Date().toISOString(), lastError: '' })
      return { ok: true, device: normalized, host, port: Number(String(normalized.serial).split(':')[1]) || candidate.port, source: candidate.source, elapsedMs: Date.now() - started }
    }
    if (scan) {
      const from = Number(store.config.scanFrom ?? DEFAULT_SCAN_FROM)
      const to = Number(store.config.scanTo ?? DEFAULT_SCAN_TO)
      const open = await scanPorts(host, from, to, Number(store.config.scanConcurrency ?? 128), Number(store.config.scanTimeoutMs ?? 140))
      for (const port of open) {
        const target = `${host}:${port}`
        const device = await connectTarget(store, target)
        if (!device) continue
        const normalized = normalizeResult ? await normalize(store, device, host) : device
        saveSaved({ host, port: Number(String(normalized.serial).split(':')[1]) || port, at: new Date().toISOString() })
        if (store.auto) store.setAuto({ status: 'ready', host, port: Number(String(normalized.serial).split(':')[1]) || port, lastSuccess: new Date().toISOString(), lastError: '' })
        return { ok: true, device: normalized, host, port: Number(String(normalized.serial).split(':')[1]) || port, source: 'scan', elapsedMs: Date.now() - started }
      }
    }
    throw new Error(`手机 ${host} 没有可用的 ADB 端口。请在手机上打开“无线调试”，并确认已与本机配对；首次使用需要配对码。`)
  } catch (error) {
    const message = String(error?.message ?? error)
    if (store.auto) store.setAuto({ status: 'error', lastError: message.slice(0, 500) })
    throw error
  }
}

export function startAutoConnect(store) {
  if (!store.auto || store.auto.enabled === false) return () => {}
  let stopped = false
  let running = false
  const tick = async () => {
    if (stopped || running || store.auto.enabled === false) return
    if (store.devices.some((device) => device.state === 'device')) return
    running = true
    try {
      await autoConnect(store, { scan: false })
    } catch {
      /* status is recorded */
    } finally {
      running = false
    }
  }
  const first = setTimeout(tick, 3000)
  const timer = setInterval(tick, Number(store.config.autoIntervalMs ?? AUTO_INTERVAL_MS))
  return () => {
    stopped = true
    clearTimeout(first)
    clearInterval(timer)
  }
}

export function autoSnapshot(store) {
  return store.auto ?? null
}
