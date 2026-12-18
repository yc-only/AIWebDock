import { app, Menu, nativeTheme } from 'electron'
import { cleanUserAgent } from '../shared/logic'
import { store } from './store'
import { ball } from './ballWindow'
import { panel } from './panelWindow'
import { dock } from './dockWindow'
import { registerIpc } from './ipcHandlers'
import { applyShortcut, setShortcutHandler, unregisterAll } from './shortcuts'
import { applyAutoLaunch } from './autoLaunch'
import { ensureIcon, setIconUpdatedHandler } from './favicon'
import { applyTheme, broadcast, showDock, togglePanelFromShortcut } from './controller'
import { settingsWin } from './settingsWindow'
import { isMac, runtime } from './env'

app.setName('AIWebDock')
if (process.platform === 'win32') app.setAppUserModelId('com.aiwebdock.app')

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    ball.show()
    showDock()
  })

  app.whenReady().then(() => {
    app.userAgentFallback = cleanUserAgent(app.userAgentFallback)
    if (isMac) {
      app.dock?.hide()
      // Keep standard edit shortcuts (Cmd+C / Cmd+V ...) working inside web pages.
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])
      )
    } else {
      Menu.setApplicationMenu(null)
    }

    const s = store().get()
    applyTheme(s.settings.theme)
    nativeTheme.on('updated', () => {
      dock.applyTheme()
      settingsWin.applyTheme()
    })
    registerIpc()
    store().onChange(() => broadcast())
    setIconUpdatedHandler(() => broadcast())

    dock.setHooks({
      onTabsChanged: () => {
        ball.resetDrag()
        panel.refresh()
        ball.pushState()
      },
      showPanelAtCursor: () => panel.showAtCursor()
    })
    panel.onHidden = () => ball.scheduleTuck()
    ball.holdOpen = () => panel.isVisible()

    ball.create()
    panel.create()

    setShortcutHandler(togglePanelFromShortcut)
    const sc = applyShortcut(s.settings.shortcut)
    if (!sc.ok) console.warn('[shortcut]', sc.error)
    applyAutoLaunch(s.settings.autoLaunch)

    // Warm up favicons for enabled entries in the background.
    setTimeout(() => {
      for (const e of store().get().entries) if (e.enabled) void ensureIcon(e)
    }, 1500)
  })

  // Closing all windows must not quit: the app lives in the floating ball.
  app.on('window-all-closed', () => {
    if (runtime.quitting) app.quit()
  })

  app.on('activate', () => {
    ball.show()
  })

  app.on('before-quit', () => {
    runtime.quitting = true
    store().flush()
  })

  app.on('will-quit', () => {
    unregisterAll()
  })
}
