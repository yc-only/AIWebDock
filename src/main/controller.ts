/** Central app actions shared by IPC handlers, menus and shortcuts. */
import { app, Menu, nativeTheme, session } from 'electron'
import type { Settings, ShortcutResult, ThemeMode } from '../shared/types'
import { store } from './store'
import { ball } from './ballWindow'
import { panel } from './panelWindow'
import { dock } from './dockWindow'
import { settingsWin } from './settingsWindow'
import { applyShortcut } from './shortcuts'
import { applyAutoLaunch } from './autoLaunch'
import { runtime } from './env'

export function broadcast(): void {
  ball.pushState()
  panel.refresh()
  dock.pushState()
  settingsWin.notify()
}

export function openEntry(id: string): void {
  panel.hide()
  dock.open(id)
}

export function togglePanelFromBall(): void {
  panel.toggleAt(ball.anchorRect())
}

/** Global shortcut: toggle the selection panel near the ball. */
export function togglePanelFromShortcut(): void {
  if (panel.isVisible()) return panel.hide()
  ball.show()
  panel.showAt(ball.anchorRect())
}

export function openRecent(): void {
  const s = store().get()
  const id =
    s.recent.find((r) => s.entries.some((e) => e.id === r && e.enabled)) ??
    [...s.entries].filter((e) => e.enabled).sort((a, b) => a.order - b.order)[0]?.id
  if (id) openEntry(id)
  else togglePanelFromBall()
}

export function showDock(): void {
  panel.hide()
  if (!dock.show()) openRecent()
}

export function showBallMenu(): void {
  ball.resetDrag()
  const s = store().get()
  const menu = Menu.buildFromTemplate([
    { label: '打开主窗口', click: () => showDock() },
    { label: '选择 AI…', click: () => togglePanelFromBall() },
    { label: '添加 AI…', click: () => settingsWin.open('add') },
    { label: '刷新当前页', enabled: !!dock.activeWebContents(), click: () => dock.nav('reload') },
    { type: 'separator' },
    {
      label: '悬浮球置顶',
      type: 'checkbox',
      checked: s.settings.ballAlwaysOnTop,
      click: (item) => updateSettings({ ballAlwaysOnTop: item.checked })
    },
    {
      label: '主窗口置顶',
      type: 'checkbox',
      checked: s.settings.dockAlwaysOnTop,
      click: (item) => updateSettings({ dockAlwaysOnTop: item.checked })
    },
    {
      label: '外观主题',
      submenu: [
        {
          label: '跟随系统',
          type: 'radio',
          checked: s.settings.theme === 'system',
          click: () => updateSettings({ theme: 'system' })
        },
        {
          label: '亮色',
          type: 'radio',
          checked: s.settings.theme === 'light',
          click: () => updateSettings({ theme: 'light' })
        },
        {
          label: '暗色',
          type: 'radio',
          checked: s.settings.theme === 'dark',
          click: () => updateSettings({ theme: 'dark' })
        }
      ]
    },
    { label: '设置…', click: () => settingsWin.open('general') },
    { type: 'separator' },
    { label: '退出 AIWebDock', click: () => quitApp() }
  ])
  menu.popup({ window: ball.window() ?? undefined })
}

export function applyTheme(theme: ThemeMode): void {
  nativeTheme.themeSource = theme
  dock.applyTheme()
  settingsWin.applyTheme()
}

export function updateSettings(patch: Partial<Settings>): ShortcutResult {
  let result: ShortcutResult = { ok: true }
  const cur = store().get().settings
  if (patch.shortcut !== undefined && patch.shortcut !== cur.shortcut) {
    result = applyShortcut(patch.shortcut)
    if (!result.ok) delete patch.shortcut
  }
  if (patch.autoLaunch !== undefined) applyAutoLaunch(patch.autoLaunch)
  if (patch.ballAlwaysOnTop !== undefined) ball.applyAlwaysOnTop(patch.ballAlwaysOnTop)
  if (patch.dockAlwaysOnTop !== undefined) dock.setAlwaysOnTop(patch.dockAlwaysOnTop)
  if (patch.theme !== undefined) {
    if (patch.theme === 'system' || patch.theme === 'light' || patch.theme === 'dark') applyTheme(patch.theme)
    else delete patch.theme
  }
  if (patch.ballOpacity !== undefined) patch.ballOpacity = Math.min(1, Math.max(0.3, Number(patch.ballOpacity) || 0.85))
  store().update((s) => {
    s.settings = { ...s.settings, ...patch }
  })
  return result
}

export function toggleDockTop(): void {
  updateSettings({ dockAlwaysOnTop: !store().get().settings.dockAlwaysOnTop })
}

export async function clearEntryData(id: string): Promise<void> {
  const ses = session.fromPartition(`persist:ai-${id}`)
  await ses.clearStorageData()
  await ses.clearCache()
  await ses.clearAuthCache()
  dock.reloadTab(id)
}

export function quitApp(): void {
  runtime.quitting = true
  store().flush()
  app.quit()
}
