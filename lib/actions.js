import { findNode, keyCode, parseUiXml, pngSize, runAdb, saveScreenshot } from './adb.js'

const UI_DUMP_PATH = '/sdcard/dsh-window-dump.xml'
const ADB_KEYBOARD = 'com.android.adbkeyboard/.AdbIME'

function asPort(value, fallback = 5555) {
  const port = Number(value ?? fallback)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid port ${JSON.stringify(value)}`)
  return port
}

function hostOf(value) {
  const host = String(value ?? '').trim()
  if (!/^[A-Za-z0-9._:-]+$/.test(host)) throw new Error(`Invalid host ${JSON.stringify(value)}`)
  return host
}

function adbText(error) {
  return String(error?.adbMessage ?? error?.message ?? error)
}

export async function listDevices(store, options = {}) {
  await store.refreshDevices(Boolean(options.refresh))
  await store.ensureVersion()
  return { adb: store.snapshot().adb, devices: store.devices, selected: store.selected }
}

export async function selectDevice(store, serial) {
  const device = await store.pickDevice(serial)
  return { device, devices: store.devices }
}

export async function connectDevice(store, args = {}) {
  const host = hostOf(args.host)
  const port = asPort(args.port)
  const target = `${host}:${port}`
  const text = await runAdb(store.adbPath, ['connect', target], { timeoutMs: 20_000 })
  await store.refreshDevices(true)
  return { target, output: String(text).trim(), devices: store.devices }
}

export async function pairDevice(store, args = {}) {
  const host = hostOf(args.host)
  const port = asPort(args.port)
  const code = String(args.code ?? '').trim()
  if (!code) throw new Error('pair code is required (the six-digit code shown by Android wireless debugging)')
  const target = `${host}:${port}`
  const text = await runAdb(store.adbPath, ['pair', target, code], { timeoutMs: 30_000 })
  await store.refreshDevices(true)
  return { target, output: String(text).trim(), devices: store.devices }
}

export async function wirelessDevice(store, args = {}) {
  const device = await store.pickDevice(args.serial)
  const port = asPort(args.port)
  const addressText = await runAdb(store.adbPath, ['shell', 'ip', '-f', 'inet', 'addr', 'show', 'wlan0'], { serial: device.serial, timeoutMs: 15_000 })
  const ip = String(addressText).match(/inet\s+(\d+\.\d+\.\d+\.\d+)/)?.[1] ?? ''
  if (!ip) throw new Error('Could not read the phone Wi-Fi address from wlan0. Connect the phone to Wi-Fi first.')
  const tcpip = await runAdb(store.adbPath, ['tcpip', String(port)], { serial: device.serial, timeoutMs: 15_000 })
  await new Promise((resolve) => setTimeout(resolve, 800))
  const target = `${ip}:${port}`
  const connected = await runAdb(store.adbPath, ['connect', target], { timeoutMs: 20_000 })
  await store.refreshDevices(true)
  return { device, ip, target, tcpip: String(tcpip).trim(), output: String(connected).trim(), devices: store.devices }
}

export async function disconnectDevice(store, args = {}) {
  const host = args.host ? hostOf(args.host) : ''
  const port = asPort(args.port)
  const target = host ? `${host}:${port}` : `${store.selected ?? ''}`
  const text = await runAdb(store.adbPath, ['disconnect', target].filter(Boolean), { timeoutMs: 15_000 })
  await store.refreshDevices(true)
  return { target, output: String(text).trim(), devices: store.devices }
}

export async function dumpUi(store, args = {}) {
  const device = await store.pickDevice(args.serial)
  let xml = ''
  try {
    await runAdb(store.adbPath, ['shell', 'uiautomator', 'dump', UI_DUMP_PATH], { serial: device.serial, timeoutMs: 25_000 })
    xml = await runAdb(store.adbPath, ['exec-out', 'cat', UI_DUMP_PATH], { serial: device.serial, timeoutMs: 20_000 })
  } catch (error) {
    try {
      xml = await runAdb(store.adbPath, ['exec-out', 'uiautomator', 'dump', '/dev/tty'], { serial: device.serial, timeoutMs: 25_000 })
    } catch {
      throw new Error(`UI dump failed: ${adbText(error)}`)
    }
  }
  const nodes = parseUiXml(xml)
  if (nodes.length === 0) throw new Error('UI dump returned no readable nodes. Unlock the phone and keep the screen on.')
  const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : ''
  const filtered = query ? nodes.filter((node) => [node.text, node.contentDesc, node.resourceId].some((value) => value.toLowerCase().includes(query))) : nodes
  return { device, nodes: filtered, total: nodes.length, xmlBytes: Buffer.byteLength(String(xml)) }
}

export async function resolveTarget(store, args = {}) {
  if (Number.isFinite(args.x) && Number.isFinite(args.y)) {
    const device = await store.pickDevice(args.serial)
    return { device, x: Math.round(args.x), y: Math.round(args.y), node: null, source: 'coordinates' }
  }
  const selector = [args.text, args.id, args.desc].find((value) => typeof value === 'string' && value.trim())
  if (!selector) throw new Error('Provide x and y, or text / id / desc to find a node.')
  const dump = await dumpUi(store, { serial: args.serial })
  const node = findNode(dump.nodes, selector)
  if (!node) throw new Error(`No UI node matches ${JSON.stringify(selector)}. Current nodes: ${dump.nodes.slice(0, 12).map((item) => item.text || item.contentDesc || item.resourceId).join(' | ')}`)
  return { device: dump.device, x: node.bounds.centerX, y: node.bounds.centerY, node, source: 'selector' }
}

export async function tap(store, args = {}) {
  const target = await resolveTarget(store, args)
  await runAdb(store.adbPath, ['shell', 'input', 'tap', String(target.x), String(target.y)], { serial: target.device.serial, timeoutMs: 15_000 })
  await new Promise((resolve) => setTimeout(resolve, 120))
  return { device: target.device, x: target.x, y: target.y, node: target.node, source: target.source }
}

export async function swipe(store, args = {}) {
  const device = await store.pickDevice(args.serial)
  const values = ['x1', 'y1', 'x2', 'y2'].map((key) => Number(args[key]))
  if (values.some((value) => !Number.isFinite(value))) throw new Error('swipe needs numeric x1, y1, x2, y2')
  const duration = Number.isFinite(args.duration) ? Math.max(50, Math.min(3000, Number(args.duration))) : 300
  const [x1, y1, x2, y2] = values.map((value) => Math.round(value))
  await runAdb(store.adbPath, ['shell', 'input', 'swipe', String(x1), String(y1), String(x2), String(y2), String(duration)], { serial: device.serial, timeoutMs: 15_000 })
  return { device, x1, y1, x2, y2, duration }
}

export async function pressKey(store, args = {}) {
  const device = await store.pickDevice(args.serial)
  const code = keyCode(args.key)
  await runAdb(store.adbPath, ['shell', 'input', 'keyevent', code], { serial: device.serial, timeoutMs: 15_000 })
  await new Promise((resolve) => setTimeout(resolve, 100))
  return { device, key: args.key, keycode: code }
}

async function adbKeyboardEnabled(store, serial) {
  try {
    const text = await runAdb(store.adbPath, ['shell', 'ime', 'list', '-s'], { serial, timeoutMs: 10_000 })
    return String(text).includes(ADB_KEYBOARD)
  } catch {
    return false
  }
}

async function defaultIme(store, serial) {
  try {
    const text = await runAdb(store.adbPath, ['shell', 'cmd', 'settings', 'get', 'secure', 'default_input_method'], { serial, timeoutMs: 10_000 })
    return String(text).trim().split(/\r?\n/)[0] || ''
  } catch {
    return ''
  }
}

async function setIme(store, serial, ime) {
  await runAdb(store.adbPath, ['shell', 'ime', 'set', ime], { serial, timeoutMs: 10_000 })
}

function escapeText(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/ /g, '%s')
    .replace(/(['"`$&|;<>()\[\]{}*?!#~])/g, '\\$1')
}

export async function typeText(store, args = {}) {
  const device = await store.pickDevice(args.serial)
  const text = String(args.text ?? '')
  if (!text) throw new Error('text is required')
  const unicode = /[^\x00-\x7F]/.test(text)
  let imeRestored = true
  if (unicode) {
    if (!(await adbKeyboardEnabled(store, device.serial))) {
      throw new Error('This text contains non-ASCII characters. Install and enable ADBKeyboard (com.android.adbkeyboard/.AdbIME) on the phone, then retry.')
    }
    const previous = await defaultIme(store, device.serial)
    const switched = previous !== ADB_KEYBOARD
    if (switched) {
      await setIme(store, device.serial, ADB_KEYBOARD)
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
    const payload = Buffer.from(text, 'utf8').toString('base64')
    try {
      await runAdb(store.adbPath, ['shell', 'am', 'broadcast', '-a', 'ADB_INPUT_B64', '--es', 'msg', payload], { serial: device.serial, timeoutMs: 15_000 })
      await new Promise((resolve) => setTimeout(resolve, 350))
    } finally {
      if (switched && previous) {
        try {
          await setIme(store, device.serial, previous)
        } catch {
          imeRestored = false
        }
      }
    }
  } else {
    const escaped = escapeText(text)
    await runAdb(store.adbPath, ['shell', `input text '${escaped.replace(/'/g, `'\\''`)}'`], { serial: device.serial, timeoutMs: 15_000 })
  }
  if (args.submit === true) {
    await runAdb(store.adbPath, ['shell', 'input', 'keyevent', 'KEYCODE_ENTER'], { serial: device.serial, timeoutMs: 15_000 })
  }
  await new Promise((resolve) => setTimeout(resolve, 150))
  return { device, text, unicode, submit: args.submit === true, imeRestored }
}

export async function captureFrame(store, args = {}) {
  const device = await store.pickDevice(args.serial)
  const buffer = await runAdb(store.adbPath, ['exec-out', 'screencap', '-p'], { serial: device.serial, encoding: 'buffer', timeoutMs: 25_000 })
  if (!Buffer.isBuffer(buffer) || buffer.length < 24 || buffer.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error('screencap did not return a PNG. Unlock the phone and try again.')
  }
  const saved = args.save === false ? null : saveScreenshot(buffer, store.config)
  const size = pngSize(buffer)
  const meta = { ...(saved || {}), ...size, device: device.serial, model: device.model, at: new Date().toISOString() }
  store.setScreenshot(meta, buffer)
  return { meta, buffer }
}

export async function screenshot(store, args = {}) {
  const { meta } = await captureFrame(store, args)
  return meta
}

export async function openApp(store, args = {}) {
  const device = await store.pickDevice(args.serial)
  const pkg = String(args.package ?? '').trim()
  if (!pkg) throw new Error('package is required, for example com.android.settings')
  const activity = String(args.activity ?? '').trim()
  const command = activity
    ? ['shell', 'am', 'start', '-n', `${pkg}/${activity}`]
    : ['shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1']
  const output = await runAdb(store.adbPath, command, { serial: device.serial, timeoutMs: 20_000 })
  return { device, package: pkg, activity, output: String(output).trim().slice(0, 1000) }
}

export async function currentForeground(store, args = {}) {
  const device = await store.pickDevice(args.serial)
  const text = await runAdb(store.adbPath, ['shell', 'dumpsys', 'window', 'windows'], { serial: device.serial, timeoutMs: 20_000 })
  const matches = [...String(text).matchAll(/mCurrentFocus=([^\n]+)/g)].map((match) => match[1].trim())
  const activity = matches[0] ?? ''
  return { device, activity }
}

export async function shell(store, args = {}) {
  const device = await store.pickDevice(args.serial)
  const command = String(args.command ?? '').trim()
  if (!command) throw new Error('command is required')
  const output = await runAdb(store.adbPath, ['shell', command], { serial: device.serial, timeoutMs: 30_000 })
  return { device, command, output: String(output).slice(0, 8000) }
}
