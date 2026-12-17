import { describe, expect, it } from 'vitest'
import { migrateState, sortEntries, touchRecent, makeEntryId } from '../src/shared/logic'
import { DEFAULT_ENTRIES, DEFAULT_SETTINGS, RECENT_LIMIT } from '../src/shared/defaults'
import type { AiEntry } from '../src/shared/types'

describe('migrateState', () => {
  it('returns defaults for empty input', () => {
    const s = migrateState(null)
    expect(s.entries.map((e) => e.id)).toEqual(DEFAULT_ENTRIES.map((e) => e.id))
    expect(s.settings).toEqual(DEFAULT_SETTINGS)
    expect(s.recent).toEqual([])
  })

  it('keeps custom entries and adds new builtins', () => {
    const s = migrateState({
      entries: [
        { id: 'chatgpt', name: 'GPT', url: 'https://chatgpt.com/', enabled: false, order: 0, builtin: true },
        { id: 'mine', name: 'Mine', url: 'https://mine.example/', enabled: true, order: 1, builtin: false }
      ]
    })
    expect(s.entries[0]).toMatchObject({ id: 'chatgpt', name: 'GPT', enabled: false })
    expect(s.entries[1]).toMatchObject({ id: 'mine', builtin: false })
    expect(s.entries.length).toBe(DEFAULT_ENTRIES.length + 1)
    // new builtins appended after existing ones
    expect(s.entries.find((e) => e.id === 'claude')!.order).toBeGreaterThan(1)
  })

  it('does not re-add removed builtins', () => {
    const s = migrateState({
      entries: [{ id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/', enabled: true, order: 0, builtin: true }],
      removedBuiltins: ['claude']
    })
    expect(s.entries.some((e) => e.id === 'claude')).toBe(false)
    expect(s.removedBuiltins).toEqual(['claude'])
  })

  it('drops invalid entries and dangling references', () => {
    const s = migrateState({
      entries: [{ id: 'chatgpt', url: 'https://chatgpt.com/' }, { foo: 1 }, null],
      recent: ['chatgpt', 'ghost'],
      openTabs: ['ghost', 'chatgpt'],
      activeTab: 'ghost',
      settings: { ballOpacity: 5, panelSort: 'weird', theme: 'neon', shortcut: 'Alt+K' }
    })
    expect(s.recent).toEqual(['chatgpt'])
    expect(s.openTabs).toEqual(['chatgpt'])
    expect(s.activeTab).toBe('chatgpt')
    expect(s.settings.ballOpacity).toBe(1)
    expect(s.settings.panelSort).toBe('recent')
    expect(s.settings.theme).toBe('system')
    expect(s.settings.shortcut).toBe('Alt+K')
    expect(s.entries[0].name).toBe('chatgpt')
  })
})

describe('touchRecent', () => {
  it('moves id to the front without duplicates', () => {
    expect(touchRecent(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c'])
    expect(touchRecent([], 'x')).toEqual(['x'])
  })
  it('respects the limit', () => {
    const many = Array.from({ length: RECENT_LIMIT }, (_, i) => `e${i}`)
    const r = touchRecent(many, 'new')
    expect(r.length).toBe(RECENT_LIMIT)
    expect(r[0]).toBe('new')
  })
})

describe('sortEntries', () => {
  const mk = (id: string, order: number): AiEntry => ({ id, name: id, url: `https://${id}.com`, enabled: true, order, builtin: false })
  const list = [mk('a', 0), mk('b', 1), mk('c', 2), mk('d', 3)]
  it('manual sort uses order', () => {
    expect(sortEntries([...list].reverse(), ['d'], 'manual').map((e) => e.id)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('recent sort puts recently used first, rest by order', () => {
    expect(sortEntries(list, ['c', 'a'], 'recent').map((e) => e.id)).toEqual(['c', 'a', 'b', 'd'])
  })
})

describe('makeEntryId', () => {
  it('slugifies names and avoids collisions', () => {
    expect(makeEntryId('My AI', 'https://x.com', [])).toBe('my-ai')
    expect(makeEntryId('My AI', 'https://x.com', ['my-ai'])).toBe('my-ai-2')
  })
  it('falls back to hostname for non-latin names', () => {
    expect(makeEntryId('智谱清言', 'https://chatglm.cn/', [])).toBe('chatglm-cn')
  })
})
