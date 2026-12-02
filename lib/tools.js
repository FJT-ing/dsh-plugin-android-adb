import { basename } from 'node:path'
import * as actions from './actions.js'
import { autoConnect } from './auto.js'

function json(value) {
  return JSON.stringify(value, null, 2)
}

function renderValue(value) {
  if (!value || typeof value !== 'object') return String(value)
  if (Array.isArray(value.nodes)) {
    const header = `${value.device?.model ?? value.device?.serial ?? 'device'} — ${value.nodes.length} node(s) of ${value.total ?? value.nodes.length}`
    const lines = value.nodes.slice(0, 80).map((node) => {
      const label = node.text || node.contentDesc || node.resourceId || node.className
      const id = node.resourceId ? ` ${node.resourceId}` : ''
      return `  ${node.ref} ${node.className}${id} [${node.bounds.centerX},${node.bounds.centerY}] ${String(label).slice(0, 100)}`
    })
    return [header, ...lines].join('\n')
  }
  if (Array.isArray(value.devices)) {
    const lines = value.devices.length === 0 ? ['No Android devices.'] : value.devices.map((device) => `  ${device.serial}  ${device.state}  ${device.model || device.description || ''}`)
    return [`ADB ${value.adb?.version ?? ''} (${value.adb?.path ?? ''})`, ...lines].join('\n')
  }
  return json(value)
}

const DEVICE_PROP = { type: 'string', description: 'Optional device serial from phone_devices; defaults to the selected device.' }

function targetProps(extra = {}) {
  return {
    serial: DEVICE_PROP,
    x: { type: 'number', description: 'Optional screen X coordinate in pixels.' },
    y: { type: 'number', description: 'Optional screen Y coordinate in pixels.' },
    text: { type: 'string', description: 'Optional visible text to match when x/y are omitted.' },
    id: { type: 'string', description: 'Optional resource id to match when x/y are omitted.' },
    desc: { type: 'string', description: 'Optional content-desc to match when x/y are omitted.' },
    ...extra,
  }
}

function makeTool(store, attachments, spec) {
  return {
    name: spec.name,
    description: spec.description,
    parameters: { type: 'object', properties: spec.properties, required: spec.required ?? [] },
    output: {
      schema: {},
      render: (_args, value) => {
        const blocks = [{ type: 'text', text: renderValue(value) }]
        if (value && value.attachment) blocks.push({ type: 'image', attachment: value.attachment })
        return blocks
      },
    },
    timeoutMs: spec.timeoutMs ?? 60_000,
    isConcurrencySafe: () => false,
    presentCall: (args) => ({
      card: 'generic',
      title: spec.name,
      kind: 'other',
      rawInput: args,
      content: [{ type: 'text', text: spec.present?.(args) ?? spec.description.split('.')[0] }],
    }),
    async execute(args = {}) {
      return store.run(spec.name, spec.label ?? spec.name, args, args?.serial, async () => {
        const value = await spec.run(args)
        if (spec.name !== 'phone_screenshot') return value
        const buffer = store.lastBuffer
        if (!attachments || !buffer) return value
        const attachment = await attachments.saveImage({ data: buffer, mediaType: 'image/png', name: basename(value.path) })
        return { ...value, attachment }
      })
    },
  }
}

export function createTools(store, attachments) {
  const list = [
    makeTool(store, attachments, {
      name: 'phone_devices',
      description: 'List Android devices visible to ADB, including USB and wireless devices, and show the selected device. Use it first before any phone operation.',
      properties: { refresh: { type: 'boolean', description: 'Force a fresh adb devices scan.' } },
      run: (args) => actions.listDevices(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_pair',
      description: 'Pair a phone for wireless ADB using Android 11+ wireless debugging. Requires the pairing host, pairing port and six-digit pairing code shown on the phone.',
      properties: {
        host: { type: 'string', description: 'Phone IP address shown under Wireless debugging > Pair device with pairing code.' },
        port: { type: 'integer', description: 'Pairing port shown on the phone (not 5555).' },
        code: { type: 'string', description: 'Six-digit pairing code.' },
      },
      required: ['host', 'port', 'code'],
      timeoutMs: 45_000,
      run: (args) => actions.pairDevice(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_connect',
      description: 'Connect to a phone already paired for wireless ADB (adb connect host:port). Default port 5555.',
      properties: {
        host: { type: 'string', description: 'Phone IP address.' },
        port: { type: 'integer', description: 'ADB TCP port, default 5555.' },
      },
      required: ['host'],
      timeoutMs: 30_000,
      run: (args) => actions.connectDevice(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_auto_connect',
      description: 'Automatically find and connect an Android phone for wireless ADB after Tailscale and Wireless debugging are enabled on the phone. Tries 5555, mDNS, and the Tailscale Android peer; set scan=true to scan ephemeral ports when the debugging port changed. Normalizes a random port to 5555 when possible.',
      properties: {
        host: { type: 'string', description: 'Optional phone IP. Defaults to the online Android peer in Tailscale or the last successful host.' },
        scan: { type: 'boolean', description: 'Scan ephemeral TCP ports 30000-61000 when mDNS and 5555 fail. Slower but works when Wireless debugging chose a new port.' },
        normalize: { type: 'boolean', description: 'After connecting on a random port, run adb tcpip 5555 and reconnect on 5555. Default true.' },
      },
      timeoutMs: 120_000,
      run: (args) => autoConnect(store, { ...args, force: true }),
    }),
    makeTool(store, attachments, {
      name: 'phone_usb_wireless',
      description: 'Switch a USB-connected phone to wireless ADB on its Wi-Fi address, then connect to it. The USB cable can be removed after this succeeds.',
      properties: {
        serial: DEVICE_PROP,
        port: { type: 'integer', description: 'TCP port to listen on, default 5555.' },
      },
      timeoutMs: 45_000,
      run: (args) => actions.wirelessDevice(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_disconnect',
      description: 'Disconnect a wireless ADB device.',
      properties: {
        host: { type: 'string', description: 'Phone IP address; omit to disconnect the selected serial.' },
        port: { type: 'integer', description: 'ADB TCP port, default 5555.' },
      },
      run: (args) => actions.disconnectDevice(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_ui',
      description: 'Read the current Android screen as a list of UI nodes: text, content description, resource id, class, bounds and center coordinates. Use the returned refs/coordinates to tap.',
      properties: {
        serial: DEVICE_PROP,
        query: { type: 'string', description: 'Optional case-insensitive filter over text, content-desc and resource id.' },
      },
      timeoutMs: 40_000,
      run: (args) => actions.dumpUi(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_screenshot',
      description: 'Capture the current Android screen as a PNG and return it as an image in the conversation. The file is also saved for the workbench.',
      properties: { serial: DEVICE_PROP },
      timeoutMs: 40_000,
      run: (args) => actions.screenshot(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_tap',
      description: 'Tap an Android screen position. Give x and y, or text/id/desc to find the node first.',
      properties: targetProps(),
      timeoutMs: 40_000,
      run: (args) => actions.tap(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_swipe',
      description: 'Swipe on the Android screen from (x1,y1) to (x2,y2); duration is optional (default 300 ms, max 3000).',
      properties: {
        serial: DEVICE_PROP,
        x1: { type: 'number' },
        y1: { type: 'number' },
        x2: { type: 'number' },
        y2: { type: 'number' },
        duration: { type: 'integer', description: 'Swipe duration in milliseconds, 50-3000.' },
      },
      required: ['x1', 'y1', 'x2', 'y2'],
      run: (args) => actions.swipe(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_text',
      description: 'Type text into the focused Android field. ASCII uses input text; Chinese or other Unicode needs ADBKeyboard installed and selected on the phone. Set submit=true to press Enter afterwards.',
      properties: {
        serial: DEVICE_PROP,
        text: { type: 'string', description: 'Text to type.' },
        submit: { type: 'boolean', description: 'Press Enter after typing.' },
      },
      required: ['text'],
      timeoutMs: 30_000,
      run: (args) => actions.typeText(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_key',
      description: 'Press an Android navigation or hardware key: back, home, enter, power, menu, app_switch, delete, tab, escape, volume_up, volume_down, camera, dpad_up/down/left/right, page_up/page_down.',
      properties: {
        serial: DEVICE_PROP,
        key: { type: 'string', description: 'Key name, e.g. back, home, enter, power.' },
      },
      required: ['key'],
      run: (args) => actions.pressKey(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_open_app',
      description: 'Launch an Android app by package name, optionally with an activity. Examples: com.android.settings, com.tencent.mm.',
      properties: {
        serial: DEVICE_PROP,
        package: { type: 'string', description: 'Android package name.' },
        activity: { type: 'string', description: 'Optional activity class, e.g. .Settings.' },
      },
      required: ['package'],
      timeoutMs: 30_000,
      run: (args) => actions.openApp(store, args),
    }),
    makeTool(store, attachments, {
      name: 'phone_shell',
      description: 'Run a raw adb shell command on the phone for advanced debugging. Return output is truncated to 8000 characters.',
      properties: {
        serial: DEVICE_PROP,
        command: { type: 'string', description: 'Shell command, e.g. dumpsys battery.' },
      },
      required: ['command'],
      timeoutMs: 40_000,
      run: (args) => actions.shell(store, args),
    }),
  ]
  return list
}
