window.__ModuleLoader__.load({
  id: 'dsh-plugin-android-adb',
  factory(require) {
    const React = require('react')
    const h = React.createElement

function formatDuration(value) {
  if (!Number.isFinite(value)) return ''
  if (value < 1000) return `${value} ms`
  return `${(value / 1000).toFixed(1)} s`
}

function formatClock(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('zh-CN', { hour12: false })
}

async function readState() {
  const response = await fetch('/android-adb/state', { cache: 'no-store' })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.ok === false) throw new Error(data.error || `state HTTP ${response.status}`)
  return data
}

async function runAction(action, args) {
  const response = await fetch('/android-adb/action', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, args: args || {} }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.ok === false) throw new Error(data.error || `action HTTP ${response.status}`)
  return data
}

function DeviceRow({ device, selected, onSelect }) {
  const state = String(device.state || 'unknown')
  const serial = String(device.serial || '')
  const host = serial.includes(':') ? ` · ${serial}` : ''
  return h('option', { value: device.serial, selected },
    `${device.model || device.serial} — ${state}${device.device ? ` (${device.device})` : ''}${host}`)
}

function Workbench() {
  const [state, setState] = React.useState(null)
  const [error, setError] = React.useState('')
  const [busy, setBusy] = React.useState('')
  const [shotToken, setShotToken] = React.useState(0)
  const [imgError, setImgError] = React.useState(false)
  const [showHistory, setShowHistory] = React.useState(false)
  const [live, setLive] = React.useState(true)
  const [frameUrl, setFrameUrl] = React.useState('')
  const [frameAt, setFrameAt] = React.useState('')
  const [liveError, setLiveError] = React.useState('')
  const [streamFailed, setStreamFailed] = React.useState(false)
  const [target, setTarget] = React.useState(() => { try { return localStorage.getItem('adbw-wireless-target') || '' } catch { return '' } })
  const mounted = React.useRef(true)
  const frameUrlRef = React.useRef('')
  const liveBusy = React.useRef(false)
  const autoTried = React.useRef(false)

  React.useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (frameUrlRef.current) URL.revokeObjectURL(frameUrlRef.current)
    }
  }, [])

  const load = React.useCallback(async () => {
    try {
      const next = await readState()
      if (!mounted.current) return
      setState(next)
      setError('')
    } catch (cause) {
      if (mounted.current) setError(String(cause && cause.message ? cause.message : cause))
    }
  }, [])

  React.useEffect(() => {
    let stopped = false
    load()
    const timer = setInterval(() => { if (!stopped) load() }, 1500)
    return () => { stopped = true; clearInterval(timer) }
  }, [load])

  const perform = React.useCallback(async (action, args) => {
    setBusy(action)
    setError('')
    try {
      const result = await runAction(action, args)
      if (mounted.current) {
        if (result.state) setState(result.state)
        setShotToken((value) => value + 1)
      }
      return result
    } catch (cause) {
      if (mounted.current) setError(String(cause && cause.message ? cause.message : cause))
      return null
    } finally {
      if (mounted.current) setBusy('')
    }
  }, [])

  const onSelect = (event) => { perform('select', { serial: event.target.value }) }
  const devices = state && Array.isArray(state.devices) ? state.devices : []
  const current = state && state.current
  const allActions = state && Array.isArray(state.actions) ? state.actions : []
  const selected = state && state.selected
  const adb = state && state.adb ? state.adb : {}
  const ready = devices.some((device) => device.state === 'device')
  const auto = state && state.auto ? state.auto : {}
  React.useEffect(() => {
    if (!state || ready || autoTried.current) return
    const host = target.trim()
    if (!host) return
    autoTried.current = true
    perform('connect', { host })
  }, [state, ready, target, perform])
  const staleErrors = ready ? allActions.filter((action) => action.status === 'error' && !action.device).length : 0
  const actions = (ready && !showHistory
    ? allActions.filter((action) => !(action.status === 'error' && !action.device))
    : allActions).filter((action) => !action.monitor)
  const shotUrl = `/android-adb/screenshot?t=${shotToken}-${encodeURIComponent(state && state.screenshot && state.screenshot.at ? state.screenshot.at : '0')}`
  const streamUrl = selected ? `/android-adb/stream.mjpg?serial=${encodeURIComponent(selected)}` : ''
  const videoMode = live && !streamFailed && Boolean(streamUrl)

  React.useEffect(() => {
    if (!live || !ready || videoMode) return
    let stopped = false
    const tick = async () => {
      if (stopped || document.hidden || liveBusy.current) return
      liveBusy.current = true
      try {
        const response = await fetch('/android-adb/frame?t=' + Date.now(), { cache: 'no-store' })
        if (!response.ok) {
          const detail = await response.json().catch(() => ({}))
          throw new Error(detail.error || `frame HTTP ${response.status}`)
        }
        const blob = await response.blob()
        const next = URL.createObjectURL(blob)
        if (stopped) { URL.revokeObjectURL(next); return }
        if (frameUrlRef.current) URL.revokeObjectURL(frameUrlRef.current)
        frameUrlRef.current = next
        setFrameUrl(next)
        setFrameAt(new Date().toISOString())
        setLiveError('')
        setImgError(false)
      } catch (cause) {
        if (!stopped) setLiveError(String(cause && cause.message ? cause.message : cause))
      } finally {
        liveBusy.current = false
      }
    }
    tick()
    const timer = setInterval(tick, 300)
    return () => { stopped = true; clearInterval(timer) }
  }, [live, ready, selected, videoMode])

  const updateTarget = (event) => {
    const value = event.target.value
    setTarget(value)
    try { localStorage.setItem('adbw-wireless-target', value) } catch { /* storage unavailable */ }
  }
  const connectWireless = () => perform('connect', { host: target.trim() })
  const disconnectWireless = () => perform('disconnect', { host: target.trim() })
  const autoNow = () => perform('auto', { scan: true })
  const toggleAuto = () => perform('auto', { enabled: !auto.enabled })
  const screenSrc = videoMode ? streamUrl : (live && frameUrl ? frameUrl : shotUrl)

  return h('div', { className: 'adbw-root' },
    h('div', { className: 'adbw-head' },
      h('div', { className: 'adbw-title' }, '手机工作台'),
      h('span', { className: `adbw-pill ${ready ? 'ok' : 'bad'}` }, ready ? (live ? '实时' : '设备就绪') : '未连接'),
      h('button', { className: 'adbw-btn', disabled: Boolean(busy), onClick: () => perform('devices', { refresh: true }) }, busy === 'devices' ? '扫描中…' : '刷新')
    ),
    h('div', { className: 'adbw-body' },
      error ? h('div', { className: 'adbw-error' }, error) : null,
      h('div', { className: 'adbw-row' },
        h('select', { className: 'adbw-select', value: selected || '', onChange: onSelect, disabled: devices.length === 0 },
          devices.length === 0 ? h('option', { value: '' }, '没有检测到 Android 设备') : null,
          devices.map((device) => h(DeviceRow, { key: device.serial, device, selected: device.serial === selected }))
        )
      ),
      h('div', { className: 'adbw-row' },
        h('button', { className: 'adbw-btn primary', disabled: Boolean(busy) || !ready, onClick: () => perform('screenshot') }, busy === 'screenshot' ? '截屏中…' : '截屏'),
        h('button', { className: 'adbw-btn', disabled: Boolean(busy) || !ready, onClick: () => perform('ui') }, busy === 'ui' ? '读屏中…' : '读屏'),
        h('button', { className: 'adbw-btn', disabled: Boolean(busy) || !ready, onClick: () => perform('key', { key: 'back' }) }, '返回'),
        h('button', { className: 'adbw-btn', disabled: Boolean(busy) || !ready, onClick: () => perform('key', { key: 'home' }) }, 'Home'),
        h('button', { className: 'adbw-btn', onClick: () => { setStreamFailed(false); setLive((value) => !value) } }, live ? '暂停实时' : '开始实时')
      ),
      h('div', { className: 'adbw-row' },
        h('input', { className: 'adbw-input', value: target, onChange: updateTarget, placeholder: '无线 IP:端口，例如 192.168.1.20:5555' }),
        h('button', { className: 'adbw-btn', disabled: Boolean(busy) || !target.trim(), onClick: connectWireless }, busy === 'connect' ? '连接中…' : '无线连接'),
        h('button', { className: 'adbw-btn', disabled: Boolean(busy) || !target.trim(), onClick: disconnectWireless }, '断开')
      ),
      h('div', { className: 'adbw-row' },
        h('button', { className: 'adbw-btn primary', disabled: Boolean(busy), onClick: autoNow }, busy === 'auto' ? '查找中…' : '自动连接'),
        h('button', { className: 'adbw-btn', disabled: Boolean(busy), onClick: toggleAuto }, auto.enabled ? '关闭自动重连' : '开启自动重连'),
        h('span', { className: 'adbw-hint' },
          auto.enabled
            ? (auto.status === 'error' ? `自动连接失败：${auto.lastError || '未找到设备'}` : auto.status === 'ready' ? `自动连接正常${auto.host ? ` · ${auto.host}` : ''}` : '自动重连已开启')
            : '自动重连已关闭')
      ),
      current ? h('div', { className: 'adbw-current' }, `正在执行：${current.label || current.tool} · ${current.device || ''}`) : null,
      h('div', { className: 'adbw-shot' },
        live ? h('span', { className: 'adbw-live' }, videoMode ? 'H.264 实时' : (frameAt ? `实时 · ${formatClock(frameAt)}` : '连接实时画面…')) : null,
        imgError || !state || (!state.screenshot && !videoMode)
          ? h('div', { className: 'adbw-shot-empty' }, state ? '还没有画面。点击“截屏”或开始实时。' : '连接工作台…')
          : null,
        (state && state.screenshot) || videoMode
          ? h('img', {
              src: screenSrc,
              alt: 'Android screen',
              onError: () => { if (videoMode) setStreamFailed(true); else setImgError(true) },
              onLoad: () => setImgError(false),
            })
          : null
      ),
      liveError ? h('div', { className: 'adbw-hint bad' }, `实时画面不可用：${liveError}`) : null,
      h('div', { className: 'adbw-section-title' },
        h('span', null, '执行记录'),
        h('span', { className: 'adbw-log-tools' },
          h('span', null, `${actions.length} 条`),
          staleErrors > 0
            ? h('button', { type: 'button', className: 'adbw-btn', onClick: () => setShowHistory((value) => !value) }, showHistory ? '隐藏历史错误' : `显示 ${staleErrors} 条历史错误`)
            : null
        )
      ),
      h('div', { className: 'adbw-log' },
        actions.length === 0 ? h('div', { className: 'adbw-hint' }, '工具调用与工作台操作会实时记录在这里。') : null,
        actions.map((action) => h('div', { key: action.id, className: 'adbw-log-row' },
          h('span', { className: `adbw-dot ${action.status}` }),
          h('div', { className: 'adbw-log-main' },
            h('div', null, `${action.label || action.tool}`),
            h('div', { className: 'adbw-log-sub' }, `${action.tool}${action.args && action.args.serial ? ` · ${action.args.serial}` : ''}`)
          ),
          h('span', { className: 'adbw-log-time' }, action.status === 'running' ? '执行中' : `${formatDuration(action.durationMs)} · ${formatClock(action.finishedAt)}`),
          action.error ? h('div', { className: 'adbw-log-error' }, action.error) : null
        ))
      ),
      h('div', { className: 'adbw-hint' }, 'USB 调试：数据线连接并在手机上允许调试。无线调试：填手机 WLAN IP 和端口（USB 执行 tcpip 5555 后可断开数据线）。')
    ),
    h('div', { className: 'adbw-foot' },
      adb.available ? `ADB ${adb.version || ''} · ${adb.path || ''}` : `ADB 不可用${adb.error ? ` · ${adb.error}` : ''}`
    )
  )
}

function OpenButton() {
  return h('button', {
    type: 'button',
    className: 'adbw-open-btn',
    title: '打开手机工作台',
    onClick: (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('android-adb:open'))
    },
  }, '▣ 手机工作台')
}

    return {
      inject: ['slots', 'sidebarRightTabs', 'sidebarRight'],
      apply(ctx) {
        const disposers = []
        const keep = (dispose) => { if (typeof dispose === 'function') disposers.push(dispose) }
        const style = document.createElement('style')
        style.setAttribute('data-plugin', 'android-adb')
        style.textContent = ".adbw-root{display:flex;flex-direction:column;height:100%;min-height:0;font-size:12px;color:#e8eefc;background:#111827}.adbw-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.08)}.adbw-title{font-size:13px;font-weight:600;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.adbw-pill{font-size:10px;padding:2px 7px;border-radius:999px;background:rgba(255,255,255,.08);color:#aeb9cc;white-space:nowrap}.adbw-pill.ok{background:rgba(34,197,94,.16);color:#86efac}.adbw-pill.bad{background:rgba(239,68,68,.16);color:#fca5a5}.adbw-body{flex:1;min-height:0;overflow:auto;padding:10px 12px;display:flex;flex-direction:column;gap:10px}.adbw-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.adbw-select,.adbw-input{flex:1;min-width:0;background:#1b2435;color:inherit;border:1px solid rgba(255,255,255,.12);border-radius:7px;padding:5px 7px;font-size:12px}.adbw-btn{border:1px solid rgba(255,255,255,.14);background:#1b2435;color:inherit;border-radius:7px;padding:4px 9px;font-size:11px;cursor:pointer;white-space:nowrap}.adbw-btn:hover{background:rgba(255,255,255,.08)}.adbw-btn:disabled{opacity:.45;cursor:not-allowed}.adbw-btn.primary{background:rgba(59,130,246,.22);border-color:rgba(96,165,250,.5);color:#bfdbfe}.adbw-shot{position:relative;border:1px solid rgba(255,255,255,.1);border-radius:9px;background:#05080f;overflow:hidden;min-height:120px;display:flex;align-items:center;justify-content:center}.adbw-shot img{display:block;width:100%;height:auto;max-height:420px;object-fit:contain}.adbw-shot-empty{font-size:11px;color:#8b98ad;padding:20px;text-align:center;line-height:1.6}.adbw-current{font-size:11px;color:#cbd5e1}.adbw-hint{font-size:11px;color:#8b98ad;line-height:1.5}.adbw-hint.bad{color:#fca5a5}.adbw-section-title{display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#aeb9cc}.adbw-log{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:6px}.adbw-log-row{display:flex;align-items:flex-start;gap:6px;padding:5px 7px;border:1px solid rgba(255,255,255,.06);border-radius:6px}.adbw-dot{width:6px;height:6px;border-radius:50%;margin-top:5px;background:#64748b}.adbw-dot.ok{background:#22c55e}.adbw-dot.error{background:#ef4444}.adbw-dot.running{background:#3b82f6}.adbw-log-main{flex:1;min-width:0}.adbw-log-sub{font-size:10px;color:#8b98ad}.adbw-log-time{font-size:10px;color:#8b98ad;white-space:nowrap}.adbw-log-error{grid-column:1/-1;font-size:10px;color:#fca5a5;white-space:pre-wrap}.adbw-log-tools{display:flex;gap:6px;align-items:center}.adbw-foot{font-size:10px;color:#64748b;padding:6px 12px;border-top:1px solid rgba(255,255,255,.06);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.adbw-open-btn{border:1px solid rgba(96,165,250,.5);background:rgba(59,130,246,.2);color:#bfdbfe;border-radius:15px;padding:4px 10px;font-size:11px;cursor:pointer}";
        keep(ctx.effect(() => { document.head.appendChild(style); return () => style.remove() }, 'android-adb: styles'))
        const layoutStyle = document.createElement('style')
        layoutStyle.setAttribute('data-plugin', 'android-adb-layout')
        layoutStyle.textContent = ".adbw-body{overflow:hidden}.adbw-input{flex:1;min-width:0;background:var(--dsw-alias-bg-layer-2,#1b2435);color:inherit;border:1px solid var(--dsw-alias-border-subtle,rgba(255,255,255,.12));border-radius:7px;padding:5px 7px;font-size:11px}.adbw-shot{flex:1 1 auto;min-height:240px;max-height:none}.adbw-shot img{width:100%;height:100%;max-height:none;object-fit:contain}.adbw-live{position:absolute;top:8px;right:8px;z-index:2;font-size:10px;padding:3px 7px;border-radius:999px;background:rgba(5,8,15,.72);color:#86efac;border:1px solid rgba(134,239,172,.3)}.adbw-log{flex:0 1 26%;min-height:96px;max-height:28%;overflow:auto}.adbw-hint.bad{color:#fca5a5}"
        keep(ctx.effect(() => { document.head.appendChild(layoutStyle); return () => layoutStyle.remove() }, 'android-adb: layout'))
        keep(ctx.effect(() => ctx.sidebarRightTabs.register({
          id: 'android-adb',
          kind: 'android-adb',
          title: () => '手机工作台',
          guide: [{ id: 'android-adb', order: 40, title: () => '手机工作台', description: () => 'ADB 设备、屏幕与执行日志' }],
        }), 'android-adb: tab'))
        keep(ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: 'android-adb',
        }, Workbench)), 'android-adb: pane'))
        keep(ctx.effect(() => ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'android-adb-open',
          order: 60,
        }, OpenButton)), 'android-adb: open button'))
        const onOpen = () => { try { ctx.sidebarRight.openTab('android-adb') } catch { /* sidebar unavailable */ } }
        window.addEventListener('android-adb:open', onOpen)
        keep(() => window.removeEventListener('android-adb:open', onOpen))
        return () => { for (const dispose of disposers.splice(0)) { try { dispose() } catch { /* gone */ } } }
      },
    }
  },
})
