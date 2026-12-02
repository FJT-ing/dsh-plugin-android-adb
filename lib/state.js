import { randomUUID } from 'node:crypto'
import { adbAvailable, adbVersion, parseDevices, resolveAdbPath, runAdb } from './adb.js'

const MAX_ACTIONS = 120
const DEVICE_CACHE_MS = 1500

function cleanArgs(args = {}) {
  const result = {}
  for (const [key, value] of Object.entries(args)) {
    if (value === undefined || value === null) continue
    if (typeof value === 'string') result[key] = value.length > 120 ? `${value.slice(0, 117)}...` : value
    else if (typeof value === 'number' || typeof value === 'boolean') result[key] = value
    else if (Array.isArray(value)) result[key] = value.slice(0, 8)
    else result[key] = String(value)
  }
  return result
}

export function createStore(config = {}) {
  const adbPath = resolveAdbPath(config)
  const actions = []
  let current = null
  let devices = []
  let selected = null
  let auto = {
    enabled: config.autoConnect !== false,
    status: 'idle',
    host: String(config.wirelessHost ?? ''),
    port: null,
    lastAttempt: '',
    lastSuccess: '',
    lastError: '',
  }
  let devicesAt = 0
  let devicesError = ''
  let version = ''
  let versionAt = 0
  let lastScreenshot = null
  let lastBuffer = null
  let refreshing = null

  async function refreshDevices(force = false) {
    if (!force && Date.now() - devicesAt < DEVICE_CACHE_MS) return devices
    if (refreshing) return refreshing
    refreshing = (async () => {
      try {
        if (!adbAvailable(adbPath)) throw new Error(`adb not found at ${adbPath}`)
        const text = await runAdb(adbPath, ['devices', '-l'], { timeoutMs: 15_000 })
        devices = parseDevices(text)
        devicesError = ''
        devicesAt = Date.now()
        if (selected && !devices.some((device) => device.serial === selected)) selected = null
        if (!selected) selected = devices.find((device) => device.state === 'device')?.serial ?? null
        return devices
      } catch (error) {
        devices = []
        devicesError = String(error?.adbMessage ?? error?.message ?? error)
        devicesAt = Date.now()
        return devices
      } finally {
        refreshing = null
      }
    })()
    return refreshing
  }

  async function ensureVersion(force = false) {
    if (!force && versionAt && Date.now() - versionAt < 60_000) return version
    try {
      version = await adbVersion(adbPath)
    } catch (error) {
      version = ''
      devicesError = devicesError || String(error?.adbMessage ?? error?.message ?? error)
    }
    versionAt = Date.now()
    return version
  }

  async function pickDevice(serial) {
    await refreshDevices()
    const wanted = typeof serial === 'string' && serial.trim() ? serial.trim() : selected
    if (wanted) {
      const found = devices.find((device) => device.serial === wanted)
      if (found) {
        if (found.state !== 'device') throw new Error(`Device ${wanted} is ${found.state}; unlock it and accept the USB debugging prompt.`)
        selected = wanted
        return found
      }
    }
    const ready = devices.find((device) => device.state === 'device')
    if (ready) { selected = ready.serial; return ready }
    if (devices.length === 0) throw new Error('No Android device is connected. Enable USB debugging and plug in the phone, or use phone_pair / phone_connect for wireless ADB.')
    throw new Error(`No ready Android device. Found: ${devices.map((device) => `${device.serial} (${device.state})`).join(', ')}`)
  }

  function snapshot() {
    return {
      ok: true,
      updatedAt: new Date().toISOString(),
      adb: {
        available: adbAvailable(adbPath),
        path: adbPath,
        version,
        error: devicesError,
      },
      devices,
      selected,
      auto,
      current,
      actions: actions.slice(0, MAX_ACTIONS),
      screenshot: lastScreenshot,
    }
  }

  async function run(tool, label, args, device, operation) {
    const action = {
      id: randomUUID().slice(0, 8),
      tool,
      label,
      args: cleanArgs(args),
      device: device ?? selected ?? '',
      status: 'running',
      startedAt: Date.now(),
      finishedAt: null,
      durationMs: null,
      error: '',
    }
    actions.unshift(action)
    if (actions.length > MAX_ACTIONS) actions.length = MAX_ACTIONS
    current = action
    try {
      const value = await operation(action)
      action.status = 'ok'
      return value
    } catch (error) {
      action.status = 'error'
      action.error = String(error?.adbMessage ?? error?.message ?? error).slice(0, 1000)
      throw error
    } finally {
      action.finishedAt = Date.now()
      action.durationMs = action.finishedAt - action.startedAt
      if (current === action) current = null
    }
  }

  return {
    config,
    adbPath,
    get selected() { return selected },
    get devices() { return devices },
    get auto() { return auto },
    get actions() { return actions },
    get screenshot() { return lastScreenshot },
    get lastBuffer() { return lastBuffer },
    refreshDevices,
    ensureVersion,
    pickDevice,
    snapshot,
    setAuto(patch = {}) { auto = { ...auto, ...patch } },
    run,
    setScreenshot(value, buffer = null) { lastScreenshot = value; lastBuffer = buffer },
  }
}
