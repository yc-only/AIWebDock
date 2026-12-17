/** Pure helpers shared by main process and tests (no electron imports). */
import type { AiEntry, AppState, PanelSort } from './types'
import { createDefaultState, DEFAULT_ENTRIES, DEFAULT_SETTINGS, RECENT_LIMIT } from './defaults'

export function touchRecent(recent: string[], id: string, limit = RECENT_LIMIT): string[] {
  return [id, ...recent.filter((r) => r !== id)].slice(0, limit)
}

export function sortEntries(entries: AiEntry[], recent: string[], mode: PanelSort): AiEntry[] {
  const manual = [...entries].sort((a, b) => a.order - b.order)
  if (mode === 'manual') return manual
  const rank = new Map(recent.map((id, i) => [id, i]))
  return manual.sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER
    const rb = rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER
    if (ra !== rb) return ra - rb
    return a.order - b.order
  })
}

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

/** Normalize user input like "chat.example.com" -> "https://chat.example.com/" */
export function normalizeUrl(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  const withProto = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  if (!isHttpUrl(withProto)) return null
  return new URL(withProto).toString()
}

/** Registrable-ish domain: last two labels (good enough for routing decisions). */
export function baseDomain(host: string): string {
  const parts = host.toLowerCase().split('.').filter(Boolean)
  if (parts.length <= 2) return parts.join('.')
  const twoLevelTlds = ['com.cn', 'net.cn', 'org.cn', 'co.uk', 'co.jp', 'com.au']
  const lastTwo = parts.slice(-2).join('.')
  if (twoLevelTlds.includes(lastTwo)) return parts.slice(-3).join('.')
  return lastTwo
}

const AUTH_HOST_PATTERNS = [
  /(^|\.)accounts\.google\.com$/,
  /(^|\.)google\.com$/,
  /(^|\.)googleusercontent\.com$/,
  /(^|\.)appleid\.apple\.com$/,
  /(^|\.)login\.microsoftonline\.com$/,
  /(^|\.)login\.live\.com$/,
  /(^|\.)microsoft\.com$/,
  /(^|\.)github\.com$/,
  /(^|\.)auth0\.com$/,
  /(^|\.)openai\.com$/,
  /(^|\.)anthropic\.com$/,
  /(^|\.)challenges\.cloudflare\.com$/,
  /(^|\.)x\.com$/,
  /(^|\.)twitter\.com$/,
  /(^|\.)wechat\.com$/,
  /(^|\.)weixin\.qq\.com$/,
  /(^|\.)qq\.com$/,
  /(^|\.)alipay\.com$/,
  /(^|\.)feishu\.cn$/,
  /(^|\.)bytedance\.com$/,
  /(^|\.)aliyun\.com$/,
  /(^|\.)taobao\.com$/,
  /(^|\.)moonshot\.cn$/
]

/**
 * Decide whether a URL opened from an AI page (window.open / target=_blank)
 * should stay inside the app (same site or a known login provider), or go to
 * the system browser.
 */
export function shouldOpenInApp(targetUrl: string, entryUrl: string): boolean {
  let target: URL
  let entry: URL
  try {
    target = new URL(targetUrl)
    entry = new URL(entryUrl)
  } catch {
    return false
  }
  if (target.protocol === 'about:') return true
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return false
  const th = target.hostname.toLowerCase()
  if (baseDomain(th) === baseDomain(entry.hostname)) return true
  return AUTH_HOST_PATTERNS.some((re) => re.test(th))
}

/** Strip Electron / app tokens so sites see a regular Chrome user agent. */
export function cleanUserAgent(ua: string): string {
  return ua
    .replace(/\s+Electron\/\S+/gi, '')
    .replace(/\s+aiwebdock\/\S+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
}

export function makeEntryId(name: string, url: string, existing: string[]): string {
  let base = slugify(name)
  if (!base) {
    try {
      base = slugify(new URL(url).hostname.replace(/^www\./, ''))
    } catch {
      base = ''
    }
  }
  if (!base) base = 'custom'
  let id = base
  let n = 2
  while (existing.includes(id)) id = `${base}-${n++}`
  return id
}

/** Merge loaded (possibly partial / older) state with defaults. */
export function migrateState(raw: unknown): AppState {
  const def = createDefaultState()
  if (!raw || typeof raw !== 'object') return def
  const r = raw as Partial<AppState>
  const entries: AiEntry[] = Array.isArray(r.entries)
    ? r.entries
        .filter((e): e is AiEntry => !!e && typeof e.id === 'string' && typeof e.url === 'string')
        .map((e, i) => ({
          id: e.id,
          name: typeof e.name === 'string' && e.name ? e.name : e.id,
          url: e.url,
          icon: typeof e.icon === 'string' && e.icon ? e.icon : undefined,
          enabled: e.enabled !== false,
          order: typeof e.order === 'number' ? e.order : i,
          builtin: !!e.builtin
        }))
    : def.entries
  // Add builtin entries introduced in newer versions (unless the user removed them).
  const removed = new Set(Array.isArray(r.removedBuiltins) ? r.removedBuiltins : [])
  const ids = new Set(entries.map((e) => e.id))
  let maxOrder = entries.reduce((m, e) => Math.max(m, e.order), -1)
  for (const b of DEFAULT_ENTRIES) {
    if (!ids.has(b.id) && !removed.has(b.id)) entries.push({ ...b, order: ++maxOrder })
  }
  const settings = { ...DEFAULT_SETTINGS, ...(r.settings ?? {}) }
  settings.ballOpacity = Math.min(1, Math.max(0.3, Number(settings.ballOpacity) || DEFAULT_SETTINGS.ballOpacity))
  if (settings.panelSort !== 'manual' && settings.panelSort !== 'recent') settings.panelSort = 'recent'
  if (settings.theme !== 'system' && settings.theme !== 'light' && settings.theme !== 'dark') settings.theme = 'system'
  const validIds = new Set(entries.map((e) => e.id))
  const recent = Array.isArray(r.recent) ? r.recent.filter((id) => validIds.has(id)) : []
  const openTabs = Array.isArray(r.openTabs) ? r.openTabs.filter((id) => validIds.has(id)) : []
  return {
    version: 1,
    entries,
    settings,
    recent,
    ballPos: r.ballPos,
    dockBounds: r.dockBounds,
    openTabs,
    activeTab: r.activeTab && validIds.has(r.activeTab) ? r.activeTab : openTabs[0],
    removedBuiltins: [...removed]
  }
}
