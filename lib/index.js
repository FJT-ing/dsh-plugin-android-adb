import { createStore } from './state.js'
import { createTools } from './tools.js'
import { registerRoutes } from './routes.js'
import { startAutoConnect } from './auto.js'

export const name = 'android-adb'
export const inject = ['tools']

function safeGet(ctx, key) {
  try {
    return ctx.get(key)
  } catch {
    return null
  }
}

export function apply(ctx, config = {}) {
  const store = createStore(config)
  const attachments = safeGet(ctx, 'attachments')
  const disposers = []

  for (const tool of createTools(store, attachments)) {
    try {
      const dispose = ctx.tools.register(tool)
      if (typeof dispose === 'function') disposers.push(dispose)
    } catch (error) {
      console.error(`[android-adb] ${tool.name} registration skipped: ${error?.message ?? error}`)
    }
  }

  try {
    const disposeInject = ctx.inject(['webServer'], (scope) => {
      try {
        for (const dispose of registerRoutes(ctx, scope, store)) {
          if (typeof dispose === 'function') disposers.push(dispose)
        }
        console.log('[android-adb] workbench routes mounted at /android-adb/state')
      } catch (error) {
        console.error(`[android-adb] workbench routes skipped: ${error?.message ?? error}`)
      }
    })
    if (typeof disposeInject === 'function') disposers.push(disposeInject)
  } catch (error) {
    console.error(`[android-adb] webServer unavailable: ${error?.message ?? error}`)
  }

  store.refreshDevices(true).catch((error) => {
    console.error(`[android-adb] initial device scan failed: ${error?.message ?? error}`)
  })

  try {
    const stopAuto = startAutoConnect(store)
    if (typeof stopAuto === 'function') disposers.push(stopAuto)
    console.log('[android-adb] wireless auto-connect enabled')
  } catch (error) {
    console.error(`[android-adb] wireless auto-connect skipped: ${error?.message ?? error}`)
  }

  return () => {
    for (const dispose of disposers.splice(0)) {
      try {
        dispose()
      } catch {
        /* already gone */
      }
    }
  }
}
