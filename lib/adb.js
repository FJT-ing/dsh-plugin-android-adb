import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { homedir, tmpdir } from 'node:os'

const DEFAULT_TIMEOUT = 30_000
const MAX_BUFFER = 32 * 1024 * 1024

export function resolveAdbPath(config = {}) {
  const configured = typeof config.adbPath === 'string' && config.adbPath.trim() ? config.adbPath.trim() : ''
  const envPath = typeof process.env.ADB_PATH === 'string' ? process.env.ADB_PATH.trim() : ''
  const candidates = [configured, envPath, join(process.cwd(), 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb'), join(homedir(), 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb')]
  for (const candidate of candidates) {
    if (!candidate) continue
    if (candidate === 'adb' || candidate === 'adb.exe') return candidate
    if (existsSync(candidate)) return resolve(candidate)
  }
  return process.platform === 'win32' ? 'adb.exe' : 'adb'
}

export function adbAvailable(adbPath) {
  if (!adbPath) return false
  if (adbPath === 'adb' || adbPath === 'adb.exe') return true
  try { return statSync(adbPath).isFile() } catch { return false }
}

export function runAdb(adbPath, args, options = {}) {
  const { serial, timeoutMs = DEFAULT_TIMEOUT, encoding = 'utf8', signal } = options
  const all = serial ? ['-s', serial, ...args] : args
  return new Promise((resolvePromise, reject) => {
    const child = execFile(adbPath, all, { encoding, timeout: timeoutMs, maxBuffer: MAX_BUFFER, windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        const text = Buffer.isBuffer(stderr) ? stderr.toString('utf8') : String(stderr ?? '')
        const out = Buffer.isBuffer(stdout) ? stdout.toString('utf8') : String(stdout ?? '')
        const message = (text || out || error.message || 'adb failed').trim()
        error.adbMessage = message.slice(0, 4000)
        reject(error)
        return
      }
      resolvePromise(stdout)
    })
    if (signal) {
      if (signal.aborted) { child.kill(); return }
      const onAbort = () => { child.kill() }
      signal.addEventListener('abort', onAbort, { once: true })
      child.once('exit', () => signal.removeEventListener('abort', onAbort))
    }
  })
}

export async function adbVersion(adbPath, signal) {
  const text = await runAdb(adbPath, ['version'], { timeoutMs: 10_000, signal })
  const line = String(text).split(/\r?\n/).map((item) => item.trim()).find(Boolean) ?? ''
  return line.replace(/^Android Debug Bridge version\s*/i, '').trim()
}

export function parseDevices(text) {
  const rows = []
  const lines = String(text ?? '').split(/\r?\n/)
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || /^List of devices attached/i.test(line) || /^\* daemon/i.test(line)) continue
    const match = line.match(/^(\S+)\s+(\S+)(?:\s+(.*))?$/)
    if (!match) continue
    const [, serial, state, tail = ''] = match
    const properties = {}
    for (const token of tail.split(/\s+/)) {
      const index = token.indexOf(':')
      if (index > 0) properties[token.slice(0, index)] = token.slice(index + 1)
    }
    rows.push({
      serial,
      state,
      model: properties.model ?? '',
      product: properties.product ?? '',
      device: properties.device ?? '',
      transportId: properties.transport_id ?? '',
      description: line,
    })
  }
  return rows
}

export function parseBounds(value) {
  const match = String(value ?? '').match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/)
  if (!match) return null
  const [, x1, y1, x2, y2] = match
  return { x1: Number(x1), y1: Number(y1), x2: Number(x2), y2: Number(y2), centerX: Math.round((Number(x1) + Number(x2)) / 2), centerY: Math.round((Number(y1) + Number(y2)) / 2) }
}

function decodeXml(value) {
  return String(value ?? '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
}

export function parseUiXml(xml) {
  const nodes = []
  const nodeRe = /<node\b([^>]*?)\/?>/g
  let match
  let order = 0
  while ((match = nodeRe.exec(String(xml ?? ''))) !== null) {
    const attrs = {}
    const attrRe = /([\w:-]+)="([^"]*)"/g
    let attr
    while ((attr = attrRe.exec(match[1])) !== null) attrs[attr[1]] = decodeXml(attr[2])
    const bounds = parseBounds(attrs.bounds)
    if (!bounds) continue
    const text = attrs.text ?? ''
    const contentDesc = attrs['content-desc'] ?? ''
    const resourceId = attrs['resource-id'] ?? ''
    const className = attrs.class ?? ''
    const clickable = attrs.clickable === 'true'
    const scrollable = attrs.scrollable === 'true'
    const enabled = attrs.enabled !== 'false'
    const focusable = attrs.focusable === 'true'
    const selected = attrs.selected === 'true'
    const checked = attrs.checked === 'true'
    if (!text && !contentDesc && !resourceId && !clickable && !scrollable && !focusable && !selected && !checked) continue
    if (!enabled && !text && !contentDesc && !resourceId) continue
    nodes.push({
      ref: `n${order++}`,
      text: text.slice(0, 300),
      contentDesc: contentDesc.slice(0, 300),
      resourceId: resourceId.slice(0, 300),
      className,
      package: attrs.package ?? '',
      clickable, longClickable: attrs['long-clickable'] === 'true', scrollable, enabled, focusable, selected, checked,
      password: attrs.password === 'true',
      bounds,
    })
  }
  return nodes
}

export function findNode(nodes, query) {
  const needle = String(query ?? '').trim().toLowerCase()
  if (!needle) return null
  const exact = nodes.find((node) => node.text.toLowerCase() === needle || node.contentDesc.toLowerCase() === needle || node.resourceId.toLowerCase() === needle)
  if (exact) return exact
  return nodes.find((node) => [node.text, node.contentDesc, node.resourceId].some((value) => value.toLowerCase().includes(needle))) ?? null
}

export function pngSize(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24) return null
  if (buffer.toString('ascii', 12, 16) !== 'IHDR') return null
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

export function screenshotDir(config = {}) {
  const configured = typeof config.screenshotDir === 'string' && config.screenshotDir.trim() ? config.screenshotDir.trim() : ''
  return resolve(configured || join(tmpdir(), 'dsh-android-adb', 'shots'))
}

export function saveScreenshot(buffer, config = {}) {
  const dir = screenshotDir(config)
  mkdirSync(dir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const path = join(dir, `phone-${stamp}.png`)
  writeFileSync(path, buffer)
  return { path, dir, name: basename(path), bytes: buffer.length, ...pngSize(buffer) }
}

export function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`
}

export function escapeInputText(value) {
  return String(value)
    .replace(/%/g, '\\%')
    .replace(/ /g, '%s')
    .replace(/([\\"'`$&|;<>()\[\]{}*?!#~])/g, '\\$1')
}

export function keyCode(key) {
  const map = {
    home: 'KEYCODE_HOME', back: 'KEYCODE_BACK', enter: 'KEYCODE_ENTER', power: 'KEYCODE_POWER',
    menu: 'KEYCODE_MENU', app_switch: 'KEYCODE_APP_SWITCH', delete: 'KEYCODE_DEL',
    tab: 'KEYCODE_TAB', escape: 'KEYCODE_ESCAPE', volume_up: 'KEYCODE_VOLUME_UP',
    volume_down: 'KEYCODE_VOLUME_DOWN', mute: 'KEYCODE_VOLUME_MUTE', camera: 'KEYCODE_CAMERA',
    dpad_up: 'KEYCODE_DPAD_UP', dpad_down: 'KEYCODE_DPAD_DOWN', dpad_left: 'KEYCODE_DPAD_LEFT', dpad_right: 'KEYCODE_DPAD_RIGHT',
    dpad_center: 'KEYCODE_DPAD_CENTER', page_up: 'KEYCODE_PAGE_UP', page_down: 'KEYCODE_PAGE_DOWN',
  }
  const normalized = String(key ?? '').trim().toLowerCase().replace(/^keycode_/, '')
  if (map[normalized]) return map[normalized]
  if (/^\d+$/.test(normalized)) return normalized
  if (/^keycode_/i.test(String(key ?? '').trim())) return String(key).trim().toUpperCase()
  throw new Error(`Unknown key ${JSON.stringify(key)}. Use a name such as back, home, enter, power, volume_up, or a numeric keycode.`)
}

export function deviceLabel(device) {
  if (!device) return 'device'
  return [device.model, device.serial].filter(Boolean).join(' · ') || device.serial || 'device'
}

export function ensureDir(path) {
  const target = dirname(path)
  if (target && target !== '.') mkdirSync(target, { recursive: true })
}

export function nowIso() { return new Date().toISOString() }
