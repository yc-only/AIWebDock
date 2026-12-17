import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { readFileSync, statSync } from 'node:fs'
import { extname } from 'node:path'
import type { InvokeChannel, InvokeMap } from '../shared/ipc'
import type { AiEntry } from '../shared/types'
import { DEFAULT_ENTRIES } from '../shared/defaults'
import { makeEntryId, normalizeUrl } from '../shared/logic'
import { store } from './store'
import { ball } from './ballWindow'
import { panel } from './panelWindow'
import { dock } from './dockWindow'
import { settingsWin } from './settingsWindow'
import { clearIconCache, ensureIcon } from './favicon'
import { entryViews, iconMap } from './views'
import {
  clearEntryData,
  openEntry,
  openRecent,
  showBallMenu,
  toggleDockTop,
  togglePanelFromBall,
  updateSettings
} from './controller'

type Handler<C extends InvokeChannel> = (
  e: IpcMainInvokeEvent,
  ...args: Parameters<InvokeMap[C]>
) => ReturnType<InvokeMap[C]> | Promise<ReturnType<InvokeMap[C]>>

function handle<C extends InvokeChannel>(channel: C, fn: Handler<C>): void {
  ipcMain.handle(channel, (e, ...args) => fn(e, ...(args as Parameters<InvokeMap[C]>)))
}

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
}

function sanitizeIcon(icon: unknown): string | undefined {
  if (typeof icon !== 'string') return undefined
  const v = icon.trim()
  if (!v) return undefined
  if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(v) && v.length < 1_000_000) return v
  if (/^https?:\/\//i.test(v)) return v
  return undefined
}

export function registerIpc(): void {
  // ---------- ball ----------
  handle('ball:get', () => ball.uiState())
  handle('ball:drag', (_e, phase) => ball.dragPhase(phase))
  handle('ball:click', () => togglePanelFromBall())
  handle('ball:dblclick', () => openRecent())
  handle('ball:contextmenu', () => showBallMenu())
  handle('ball:hover', (_e, inside) => ball.setHover(!!inside))

  // ---------- panel ----------
  handle('panel:entries', () => entryViews())
  handle('panel:hide', () => panel.hide())
  handle('panel:resize', (_e, h) => panel.setContentHeight(Number(h) || 0))

  // ---------- shared ----------
  handle('entry:open', (_e, id) => openEntry(String(id)))
  handle('settings:open', (_e, section) => {
    panel.hide()
    settingsWin.open(section ?? 'entries')
  })

  // ---------- dock ----------
  handle('dock:get', () => dock.uiState())
  handle('dock:switch', (_e, id) => dock.switchTo(String(id)))
  handle('dock:closeTab', (_e, id) => dock.closeTab(String(id)))
  handle('dock:nav', (_e, action) => dock.nav(action))
  handle('dock:toggleTop', () => toggleDockTop())
  handle('dock:collapse', () => dock.hide())
  handle('dock:showPanel', () => panel.showAtCursor())
  handle('dock:winctl', (_e, action) => dock.winctl(action))

  // ---------- settings ----------
  handle('state:get', () => ({ ...store().get(), iconMap: iconMap(), platform: process.platform }))

  handle('entries:save', (_e, incoming) => {
    if (!Array.isArray(incoming)) return
    const current = store().get().entries
    const next: AiEntry[] = []
    incoming.forEach((raw, i) => {
      const existing = current.find((c) => c.id === raw?.id)
      if (!existing) return
      const url = normalizeUrl(String(raw.url ?? '')) ?? existing.url
      const icon = sanitizeIcon(raw.icon)
      if (existing.icon !== icon || existing.url !== url) clearIconCache(existing.id)
      next.push({
        ...existing,
        name: String(raw.name ?? '').trim() || existing.name,
        url,
        icon,
        enabled: !!raw.enabled,
        order: i
      })
    })
    // Keep entries that were not part of the payload (shouldn't happen, but be safe).
    for (const c of current) if (!next.some((n) => n.id === c.id)) next.push({ ...c, order: next.length })
    store().update((s) => (s.entries = next))
    dock.syncEntries()
    for (const e of next) if (e.enabled) void ensureIcon(e)
  })

  handle('entries:add', (_e, input) => {
    const name = String(input?.name ?? '').trim()
    const url = normalizeUrl(String(input?.url ?? ''))
    if (!url) return { ok: false, error: '请输入有效的 http(s) 网址' }
    const s = store().get()
    const displayName = name || new URL(url).hostname.replace(/^www\./, '')
    const id = makeEntryId(displayName, url, s.entries.map((e) => e.id))
    const entry: AiEntry = {
      id,
      name: displayName,
      url,
      icon: sanitizeIcon(input?.icon),
      enabled: true,
      order: s.entries.reduce((m, e) => Math.max(m, e.order), -1) + 1,
      builtin: false
    }
    store().update((st) => st.entries.push(entry))
    void ensureIcon(entry)
    return { ok: true, id }
  })

  handle('entries:delete', async (_e, id) => {
    const s = store().get()
    const entry = s.entries.find((e) => e.id === id)
    if (!entry) return
    store().update((st) => {
      st.entries = st.entries.filter((e) => e.id !== id)
      st.recent = st.recent.filter((r) => r !== id)
      if (entry.builtin) st.removedBuiltins = [...new Set([...(st.removedBuiltins ?? []), id])]
    })
    dock.syncEntries()
    clearIconCache(id)
    await clearEntryData(id).catch(() => {})
  })

  handle('entries:clearData', async (_e, id) => {
    await clearEntryData(String(id))
  })

  handle('entries:resetBuiltins', () => {
    store().update((st) => {
      st.removedBuiltins = []
      let order = st.entries.reduce((m, e) => Math.max(m, e.order), -1)
      for (const b of DEFAULT_ENTRIES) {
        if (!st.entries.some((e) => e.id === b.id)) st.entries.push({ ...b, order: ++order })
      }
    })
    for (const e of store().get().entries) if (e.enabled) void ensureIcon(e)
  })

  handle('settings:update', (_e, patch) => updateSettings({ ...(patch ?? {}) }))

  handle('icon:pick', async (e) => {
    const parent = BrowserWindow.fromWebContents(e.sender) ?? undefined
    const opts: Electron.OpenDialogOptions = {
      title: '选择图标',
      properties: ['openFile'],
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico'] }]
    }
    const res = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts)
    if (res.canceled || !res.filePaths[0]) return null
    const file = res.filePaths[0]
    const mime = MIME[extname(file).toLowerCase()]
    if (!mime) return null
    if (statSync(file).size > 512 * 1024) {
      await dialog.showMessageBox({ type: 'warning', message: '图标文件过大（上限 512KB）' })
      return null
    }
    return `data:${mime};base64,${readFileSync(file).toString('base64')}`
  })
}
