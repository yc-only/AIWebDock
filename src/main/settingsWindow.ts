import { BrowserWindow, nativeTheme } from 'electron'
import { appIconPath, loadPage, preloadPath } from './env'

type Section = 'entries' | 'general' | 'add'

class SettingsWindow {
  private win: BrowserWindow | null = null

  window(): BrowserWindow | null {
    return this.win && !this.win.isDestroyed() ? this.win : null
  }

  open(section: Section = 'entries'): void {
    let w = this.window()
    if (!w) {
      w = new BrowserWindow({
        width: 820,
        height: 640,
        minWidth: 640,
        minHeight: 480,
        show: false,
        title: 'AIWebDock 设置',
        icon: appIconPath(),
        autoHideMenuBar: true,
        backgroundColor: nativeTheme.shouldUseDarkColors ? '#1f2023' : '#f7f7f9',
        webPreferences: {
          preload: preloadPath(),
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false
        }
      })
      this.win = w
      w.setMenuBarVisibility(false)
      w.on('closed', () => (this.win = null))
      const created = w
      loadPage(w.webContents, 'settings').then(() => {
        created.webContents.send('settings:section', section)
        created.show()
      })
      return
    }
    w.webContents.send('settings:section', section)
    if (w.isMinimized()) w.restore()
    w.show()
    w.focus()
  }

  applyTheme(): void {
    this.window()?.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#1f2023' : '#f7f7f9')
  }

  notify(): void {
    const w = this.window()
    if (w && !w.webContents.isDestroyed()) w.webContents.send('state:changed', null)
  }
}

export const settingsWin = new SettingsWindow()
