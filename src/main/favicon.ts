import { app, net, session } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import type { AiEntry } from '../shared/types'

const MAX_BYTES = 512 * 1024
const cache = new Map<string, string | null>()
const inflight = new Map<string, Promise<void>>()
let onUpdated: ((id: string) => void) | null = null

function iconDir(): string {
  const dir = join(app.getPath('userData'), 'icons')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

function cacheFile(id: string): string {
  return join(iconDir(), `${id}.txt`)
}

export function setIconUpdatedHandler(fn: (id: string) => void): void {
  onUpdated = fn
}

/** Resolve the icon to show for an entry (custom > cached favicon > null). */
export function iconFor(entry: AiEntry): string | null {
  if (entry.icon) return entry.icon
  if (cache.has(entry.id)) return cache.get(entry.id) ?? null
  const f = cacheFile(entry.id)
  if (existsSync(f)) {
    try {
      const v = readFileSync(f, 'utf8')
      cache.set(entry.id, v)
      return v
    } catch {
      /* ignore */
    }
  }
  return null
}

export function clearIconCache(id: string): void {
  cache.delete(id)
  try {
    const f = cacheFile(id)
    if (existsSync(f)) unlinkSync(f)
  } catch {
    /* ignore */
  }
}

async function fetchAsDataUrl(entry: AiEntry, url: string): Promise<string | null> {
  try {
    const ses = session.fromPartition(`persist:ai-${entry.id}`)
    const res = await ses.fetch(url, { redirect: 'follow' })
    if (!res.ok) return null
    const type = (res.headers.get('content-type') || '').split(';')[0].trim()
    if (!type.startsWith('image/')) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length === 0 || buf.length > MAX_BYTES) return null
    return `data:${type};base64,${buf.toString('base64')}`
  } catch {
    return null
  }
}

async function discoverIconUrls(entry: AiEntry): Promise<string[]> {
  const urls: string[] = []
  try {
    const ses = session.fromPartition(`persist:ai-${entry.id}`)
    const res = await ses.fetch(entry.url, { redirect: 'follow' })
    if (res.ok) {
      const html = (await res.text()).slice(0, 200_000)
      const re = /<link\b[^>]*>/gi
      const found: { href: string; score: number }[] = []
      for (const tag of html.match(re) ?? []) {
        const rel = /rel\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase() ?? ''
        if (!rel.includes('icon')) continue
        const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]
        if (!href) continue
        const score = rel.includes('apple-touch') ? 3 : /\.svg/i.test(href) ? 2 : 1
        found.push({ href: new URL(href, res.url || entry.url).toString(), score })
      }
      found.sort((a, b) => b.score - a.score)
      urls.push(...found.map((f) => f.href))
    }
  } catch {
    /* ignore */
  }
  try {
    urls.push(new URL('/favicon.ico', entry.url).toString())
  } catch {
    /* ignore */
  }
  return urls
}

function save(entry: AiEntry, dataUrl: string): void {
  cache.set(entry.id, dataUrl)
  try {
    writeFileSync(cacheFile(entry.id), dataUrl, 'utf8')
  } catch {
    /* ignore */
  }
  onUpdated?.(entry.id)
}

/** Background favicon discovery for entries without custom icons. */
export function ensureIcon(entry: AiEntry): Promise<void> {
  if (entry.icon || iconFor(entry)) return Promise.resolve()
  const existing = inflight.get(entry.id)
  if (existing) return existing
  const p = (async () => {
    for (const url of await discoverIconUrls(entry)) {
      const data = await fetchAsDataUrl(entry, url)
      if (data) {
        save(entry, data)
        return
      }
    }
  })().finally(() => inflight.delete(entry.id))
  inflight.set(entry.id, p)
  return p
}

/** Called by the dock when a page reports its favicon. */
export async function updateIconFromPage(entry: AiEntry, favicons: string[]): Promise<void> {
  if (entry.icon) return
  if (iconFor(entry)) return
  for (const url of favicons) {
    if (url.startsWith('data:image/')) {
      save(entry, url)
      return
    }
    const data = await fetchAsDataUrl(entry, url)
    if (data) {
      save(entry, data)
      return
    }
  }
}
