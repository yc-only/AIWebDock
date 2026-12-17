import {
  BrowserWindow,
  Menu,
  WebContentsView,
  clipboard,
  nativeTheme,
  screen,
  session,
  shell,
  type MenuItemConstructorOptions,
  type WebContents
} from 'electron'
import type { AiEntry, DockUiState, Rect, TabInfo } from '../shared/types'
import { cleanUserAgent, shouldOpenInApp, touchRecent } from '../shared/logic'
import { store } from './store'
import { iconFor, updateIconFromPage } from './favicon'
import { appIconPath, isMac, loadPage, preloadPath, runtime } from './env'

export const TOOLBAR_HEIGHT = 40

interface Tab {
  id: string
  view: WebContentsView | null
  title: string
  loading: boolean
}

type Hooks = {
  onTabsChanged: () => void
  showPanelAtCursor: () => void
}

const preparedSessions = new Set<string>()

function prepareSession(entryId: string): Electron.Session {
  const partition = `persist:ai-${entryId}`
  const ses = session.fromPartition(partition)
  if (!preparedSessions.has(partition)) {
    preparedSessions.add(partition)
    ses.setUserAgent(cleanUserAgent(ses.getUserAgent()))
    // Allow common permissions that chat sites use (mic for voice input, clipboard, notifications).
    ses.setPermissionRequestHandler((_wc, permission, callback) => {
      const allowed = ['media', 'clipboard-read', 'clipboard-sanitized-write', 'notifications', 'fullscreen', 'pointerLock']
      callback(allowed.includes(permission))
    })
  }
  return ses
}

class DockWindow {
  private win: BrowserWindow | null = null
  private tabs: Tab[] = []
  private active: string | null = null
  private hooks: Hooks | null = null
  private restored = false
  private saveBoundsTimer: NodeJS.Timeout | null = null

  setHooks(h: Hooks): void {
    this.hooks = h
  }

  hasTab(id: string): boolean {
    return this.tabs.some((t) => t.id === id)
  }

  activeId(): string | null {
    return this.active
  }

  isVisible(): boolean {
    return !!this.win && !this.win.isDestroyed() && this.win.isVisible() && !this.win.isMinimized()
  }

  window(): BrowserWindow | null {
    return this.win && !this.win.isDestroyed() ? this.win : null
  }

  activeWebContents(): WebContents | null {
    const t = this.tabs.find((x) => x.id === this.active)
    return t?.view?.webContents ?? null
  }

  private entry(id: string): AiEntry | undefined {
    return store().get().entries.find((e) => e.id === id)
  }

  private defaultBounds(): Rect {
    const wa = screen.getPrimaryDisplay().workArea
    const width = Math.min(1180, Math.round(wa.width * 0.75))
    const height = Math.min(860, Math.round(wa.height * 0.85))
    return { x: wa.x + Math.round((wa.width - width) / 2), y: wa.y + Math.round((wa.height - height) / 2), width, height }
  }

  private validBounds(b: Rect | undefined): Rect {
    if (!b) return this.defaultBounds()
    const visible = screen.getAllDisplays().some((d) => {
      const wa = d.workArea
      return b.x + 100 < wa.x + wa.width && b.x + b.width - 100 > wa.x && b.y >= wa.y - 10 && b.y + 40 < wa.y + wa.height
    })
    return visible ? b : this.defaultBounds()
  }

  private ensureWindow(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win
    const s = store().get()
    const b = this.validBounds(s.dockBounds)
    const win = new BrowserWindow({
      ...b,
      minWidth: 520,
      minHeight: 360,
      show: false,
      frame: false,
      titleBarStyle: isMac ? 'hiddenInset' : undefined,
      trafficLightPosition: isMac ? { x: 12, y: 13 } : undefined,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#1f2023' : '#f7f7f9',
      title: 'AIWebDock',
      icon: appIconPath(),
      alwaysOnTop: s.settings.dockAlwaysOnTop,
      webPreferences: {
        preload: preloadPath(),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    this.win = win
    loadPage(win.webContents, 'toolbar')

    win.on('close', (e) => {
      if (runtime.quitting) return
      e.preventDefault()
      this.hide()
    })
    win.on('minimize', () => {
      // Minimizing returns to the floating ball instead of the taskbar.
      if (!runtime.quitting) this.hide()
    })
    win.on('resize', () => this.layout())
    win.on('maximize', () => this.layout())
    win.on('unmaximize', () => this.layout())
    win.on('enter-full-screen', () => this.layout())
    win.on('leave-full-screen', () => this.layout())
    win.on('resized', () => this.saveBounds())
    win.on('moved', () => this.saveBounds())
    win.on('show', () => this.pushState())
    win.on('hide', () => this.pushState())
    win.on('closed', () => {
      this.win = null
      this.tabs = []
      this.active = null
    })

    if (!this.restored) {
      this.restored = true
      for (const id of s.openTabs) {
        if (this.entry(id) && !this.hasTab(id)) this.tabs.push({ id, view: null, title: '', loading: false })
      }
      this.active = s.activeTab && this.hasTab(s.activeTab) ? s.activeTab : (this.tabs[0]?.id ?? null)
    }
    return win
  }

  private saveBounds(): void {
    if (this.saveBoundsTimer) clearTimeout(this.saveBoundsTimer)
    this.saveBoundsTimer = setTimeout(() => {
      const w = this.window()
      if (!w || w.isMinimized() || w.isMaximized() || w.isFullScreen()) return
      const b = w.getBounds()
      store().update((s) => (s.dockBounds = b), true)
    }, 400)
  }

  private layout(): void {
    const w = this.window()
    if (!w) return
    const [width, height] = w.getContentSize()
    const full = w.isFullScreen()
    const top = full ? 0 : TOOLBAR_HEIGHT
    for (const t of this.tabs) {
      if (!t.view) continue
      t.view.setBounds({ x: 0, y: top, width, height: Math.max(0, height - top) })
      t.view.setVisible(t.id === this.active)
    }
  }

  private createView(tab: Tab): WebContentsView {
    const entry = this.entry(tab.id)!
    const ses = prepareSession(entry.id)
    const view = new WebContentsView({
      webPreferences: {
        session: ses,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false
      }
    })
    view.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#1f2023' : '#ffffff')
    const wc = view.webContents
    wc.setUserAgent(cleanUserAgent(wc.getUserAgent()))

    wc.setWindowOpenHandler(({ url }) => {
      const current = this.entry(tab.id)
      if (current && shouldOpenInApp(url, current.url)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 720,
            autoHideMenuBar: true,
            parent: this.window() ?? undefined,
            alwaysOnTop: this.window()?.isAlwaysOnTop() ?? false,
            webPreferences: { session: ses, sandbox: true, contextIsolation: true }
          }
        }
      }
      if (/^https?:|^mailto:/i.test(url)) shell.openExternal(url)
      return { action: 'deny' }
    })

    wc.on('did-create-window', (child) => {
      child.webContents.setUserAgent(cleanUserAgent(child.webContents.getUserAgent()))
    })

    const update = (): void => this.pushState()
    wc.on('page-title-updated', (_e, title) => {
      tab.title = title
      update()
    })
    wc.on('did-start-loading', () => {
      tab.loading = true
      update()
    })
    wc.on('did-stop-loading', () => {
      tab.loading = false
      update()
    })
    wc.on('did-navigate', update)
    wc.on('did-navigate-in-page', update)
    wc.on('page-favicon-updated', (_e, favicons) => {
      const current = this.entry(tab.id)
      if (current) void updateIconFromPage(current, favicons)
    })
    wc.on('render-process-gone', (_e, details) => {
      console.warn(`[dock] renderer gone for ${tab.id}: ${details.reason}`)
      if (details.reason !== 'clean-exit') setTimeout(() => !wc.isDestroyed() && wc.reload(), 1000)
    })
    wc.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return
      const mod = isMac ? input.meta : input.control
      const key = input.key.toLowerCase()
      if (input.key === 'F5' || (mod && key === 'r')) {
        event.preventDefault()
        wc.reload()
      } else if (mod && input.key === 'Tab') {
        event.preventDefault()
        this.cycle(input.shift ? -1 : 1)
      } else if (mod && key === 'w') {
        event.preventDefault()
        this.closeTab(tab.id)
      } else if (input.alt && input.key === 'ArrowLeft') {
        if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
      } else if (input.alt && input.key === 'ArrowRight') {
        if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward()
      } else if (input.key === 'F12') {
        wc.toggleDevTools()
      }
    })
    wc.on('context-menu', (_e, p) => {
      const items: MenuItemConstructorOptions[] = []
      if (p.linkURL) {
        items.push(
          { label: '在系统浏览器中打开链接', click: () => shell.openExternal(p.linkURL) },
          { label: '复制链接地址', click: () => clipboard.writeText(p.linkURL) },
          { type: 'separator' }
        )
      }
      if (p.isEditable) {
        items.push(
          { label: '撤销', role: 'undo', enabled: p.editFlags.canUndo },
          { label: '重做', role: 'redo', enabled: p.editFlags.canRedo },
          { type: 'separator' },
          { label: '剪切', role: 'cut', enabled: p.editFlags.canCut },
          { label: '复制', role: 'copy', enabled: p.editFlags.canCopy },
          { label: '粘贴', role: 'paste', enabled: p.editFlags.canPaste },
          { label: '全选', role: 'selectAll' }
        )
      } else if (p.selectionText) {
        items.push({ label: '复制', role: 'copy' })
      }
      if (p.mediaType === 'image' && p.srcURL) {
        items.push(
          { type: 'separator' },
          { label: '复制图片', click: () => wc.copyImageAt(p.x, p.y) },
          { label: '复制图片地址', click: () => clipboard.writeText(p.srcURL) }
        )
      }
      if (items.length) items.push({ type: 'separator' })
      items.push(
        { label: '后退', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
        { label: '前进', enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
        { label: '刷新', click: () => wc.reload() },
        { type: 'separator' },
        { label: '在系统浏览器中打开当前页', click: () => shell.openExternal(wc.getURL()) },
        { label: '检查元素', click: () => wc.inspectElement(p.x, p.y) }
      )
      Menu.buildFromTemplate(items).popup({ window: this.window() ?? undefined })
    })

    this.window()!.contentView.addChildView(view)
    wc.loadURL(entry.url).catch((err) => console.warn(`[dock] load failed for ${entry.id}:`, err?.message ?? err))
    return view
  }

  /** Open an entry (create tab or switch to it) and show the window. */
  open(id: string): void {
    const entry = this.entry(id)
    if (!entry) return
    this.ensureWindow()
    if (!this.hasTab(id)) this.tabs.push({ id, view: null, title: '', loading: true })
    this.activate(id)
    this.show()
    store().update((s) => {
      s.recent = touchRecent(s.recent, id)
    })
  }

  private activate(id: string): void {
    const tab = this.tabs.find((t) => t.id === id)
    if (!tab) return
    this.active = id
    if (!tab.view) tab.view = this.createView(tab)
    this.layout()
    if (this.isVisible()) tab.view.webContents.focus()
    this.persistTabs()
    this.pushState()
  }

  switchTo(id: string): void {
    if (!this.hasTab(id)) return
    this.activate(id)
    store().update((s) => {
      s.recent = touchRecent(s.recent, id)
    })
  }

  cycle(dir: 1 | -1): void {
    if (this.tabs.length < 2) return
    const i = this.tabs.findIndex((t) => t.id === this.active)
    const next = this.tabs[(i + dir + this.tabs.length) % this.tabs.length]
    this.switchTo(next.id)
  }

  closeTab(id: string): void {
    const i = this.tabs.findIndex((t) => t.id === id)
    if (i < 0) return
    const [tab] = this.tabs.splice(i, 1)
    if (tab.view) {
      this.window()?.contentView.removeChildView(tab.view)
      if (!tab.view.webContents.isDestroyed()) tab.view.webContents.close()
    }
    if (this.active === id) {
      const next = this.tabs[Math.min(i, this.tabs.length - 1)]
      this.active = next?.id ?? null
      if (next) this.activate(next.id)
    }
    this.persistTabs()
    this.pushState()
    if (!this.tabs.length) this.hide()
  }

  /** Reload a tab's page (e.g. after clearing its data). */
  reloadTab(id: string): void {
    const t = this.tabs.find((x) => x.id === id)
    if (t?.view && !t.view.webContents.isDestroyed()) {
      const e = this.entry(id)
      if (e) t.view.webContents.loadURL(e.url)
    }
  }

  /** Called when entries are edited in settings. */
  syncEntries(): void {
    const ids = new Set(store().get().entries.map((e) => e.id))
    for (const t of [...this.tabs]) if (!ids.has(t.id)) this.closeTab(t.id)
    this.pushState()
  }

  nav(action: 'back' | 'forward' | 'reload' | 'home'): void {
    const wc = this.activeWebContents()
    if (!wc) return
    if (action === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
    else if (action === 'forward' && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward()
    else if (action === 'reload') wc.reload()
    else if (action === 'home') {
      const e = this.active ? this.entry(this.active) : undefined
      if (e) wc.loadURL(e.url)
    }
  }

  setAlwaysOnTop(v: boolean): void {
    this.window()?.setAlwaysOnTop(v)
    this.pushState()
  }

  applyTheme(): void {
    const bg = nativeTheme.shouldUseDarkColors ? '#1f2023' : '#f7f7f9'
    const viewBg = nativeTheme.shouldUseDarkColors ? '#1f2023' : '#ffffff'
    this.window()?.setBackgroundColor(bg)
    for (const t of this.tabs) t.view?.setBackgroundColor(viewBg)
  }

  /** Show the window, restoring the last active tab. Returns false if nothing to show. */
  show(): boolean {
    const w = this.ensureWindow()
    if (!this.tabs.length) return false
    if (this.active && !this.tabs.find((t) => t.id === this.active)?.view) this.activate(this.active)
    if (w.isMinimized()) w.restore()
    w.show()
    w.focus()
    this.layout()
    this.activeWebContents()?.focus()
    this.pushState()
    this.hooks?.onTabsChanged()
    return true
  }

  hide(): void {
    const w = this.window()
    if (!w) return
    if (w.isFullScreen()) w.setFullScreen(false)
    w.hide()
    this.pushState()
    this.hooks?.onTabsChanged()
  }

  toggle(): void {
    if (this.isVisible() && this.window()?.isFocused()) this.hide()
    else if (!this.show()) this.hooks?.showPanelAtCursor()
  }

  winctl(action: 'minimize' | 'maximize' | 'close'): void {
    const w = this.window()
    if (!w) return
    if (action === 'minimize' || action === 'close') this.hide()
    else if (w.isMaximized()) w.unmaximize()
    else w.maximize()
  }

  private persistTabs(): void {
    const ids = this.tabs.map((t) => t.id)
    const active = this.active ?? undefined
    store().update((s) => {
      s.openTabs = ids
      s.activeTab = active
    }, true)
  }

  uiState(): DockUiState {
    const entries = store().get().entries
    const tabs: TabInfo[] = this.tabs.map((t) => {
      const e = entries.find((x) => x.id === t.id)!
      const wc = t.view && !t.view.webContents.isDestroyed() ? t.view.webContents : null
      return {
        id: t.id,
        name: e?.name ?? t.id,
        iconSrc: e ? iconFor(e) : null,
        title: t.title,
        loading: t.loading,
        canGoBack: wc?.navigationHistory.canGoBack() ?? false,
        canGoForward: wc?.navigationHistory.canGoForward() ?? false
      }
    })
    return {
      tabs,
      activeTab: this.active,
      alwaysOnTop: this.window()?.isAlwaysOnTop() ?? store().get().settings.dockAlwaysOnTop,
      platform: process.platform
    }
  }

  pushState(): void {
    const w = this.window()
    if (!w || w.webContents.isDestroyed()) return
    w.webContents.send('dock:state', this.uiState())
    const active = this.tabs.find((t) => t.id === this.active)
    const e = active ? this.entry(active.id) : undefined
    w.setTitle(e ? `${e.name} - AIWebDock` : 'AIWebDock')
  }

  destroy(): void {
    const w = this.window()
    if (w) w.destroy()
  }
}

export const dock = new DockWindow()
