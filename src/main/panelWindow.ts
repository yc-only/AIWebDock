import { BrowserWindow, screen } from 'electron'
import { panelPosition } from '../shared/geometry'
import type { Rect } from '../shared/types'
import { loadPage, preloadPath } from './env'
import { entryViews } from './views'

const PANEL_WIDTH = 312
const PANEL_MIN_H = 140
const PANEL_MAX_H = 520

class PanelWindow {
  private win: BrowserWindow | null = null
  private height = 260
  private shownAt = 0
  private anchor: Rect | null = null
  onHidden: () => void = () => {}

  window(): BrowserWindow | null {
    return this.win && !this.win.isDestroyed() ? this.win : null
  }

  create(): void {
    const win = new BrowserWindow({
      width: PANEL_WIDTH,
      height: this.height,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      title: 'AIWebDock Panel',
      webPreferences: {
        preload: preloadPath(),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    win.setAlwaysOnTop(true, 'pop-up-menu')
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    this.win = win
    loadPage(win.webContents, 'panel')
    win.on('blur', () => {
      // Ignore the blur that can immediately follow show() on some platforms.
      if (Date.now() - this.shownAt < 200) return
      this.hide()
    })
    win.on('closed', () => (this.win = null))
  }

  isVisible(): boolean {
    return !!this.window()?.isVisible()
  }

  private place(): void {
    const w = this.window()
    if (!w || !this.anchor) return
    const area = screen.getDisplayNearestPoint({ x: this.anchor.x, y: this.anchor.y }).workArea
    const p = panelPosition(this.anchor, { width: PANEL_WIDTH, height: this.height }, area)
    w.setBounds({ x: p.x, y: p.y, width: PANEL_WIDTH, height: this.height })
  }

  showAt(anchor: Rect): void {
    const w = this.window()
    if (!w) return
    this.anchor = anchor
    this.place()
    this.refresh()
    this.shownAt = Date.now()
    w.show()
    w.focus()
    w.webContents.send('panel:focus', null)
  }

  showAtCursor(): void {
    const c = screen.getCursorScreenPoint()
    this.showAt({ x: c.x - 4, y: c.y - 4, width: 8, height: 8 })
  }

  toggleAt(anchor: Rect): void {
    if (this.isVisible()) this.hide()
    else this.showAt(anchor)
  }

  hide(): void {
    const w = this.window()
    if (!w || !w.isVisible()) return
    w.hide()
    this.onHidden()
  }

  setContentHeight(h: number): void {
    const next = Math.max(PANEL_MIN_H, Math.min(PANEL_MAX_H, Math.ceil(h)))
    if (next === this.height) return
    this.height = next
    if (this.isVisible()) this.place()
    else this.window()?.setSize(PANEL_WIDTH, next)
  }

  refresh(): void {
    const w = this.window()
    if (w && !w.webContents.isDestroyed()) w.webContents.send('panel:entries', entryViews())
  }
}

export const panel = new PanelWindow()
