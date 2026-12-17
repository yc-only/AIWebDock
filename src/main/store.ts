import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppState } from '../shared/types'
import { migrateState } from '../shared/logic'

type Listener = (state: AppState) => void

class Store {
  private state: AppState
  private file: string
  private timer: NodeJS.Timeout | null = null
  private listeners = new Set<Listener>()

  constructor() {
    const dir = app.getPath('userData')
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    this.file = join(dir, 'config.json')
    let raw: unknown = null
    try {
      if (existsSync(this.file)) raw = JSON.parse(readFileSync(this.file, 'utf8'))
    } catch (err) {
      console.error('[store] failed to read config, using defaults', err)
    }
    this.state = migrateState(raw)
    this.flush()
  }

  get(): AppState {
    return this.state
  }

  /** Mutate state and schedule a debounced save. `silent` skips change listeners. */
  update(mutator: (s: AppState) => void, silent = false): void {
    mutator(this.state)
    this.scheduleSave()
    if (!silent) for (const l of this.listeners) l(this.state)
  }

  onChange(l: Listener): () => void {
    this.listeners.add(l)
    return () => this.listeners.delete(l)
  }

  private scheduleSave(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.flush(), 300)
  }

  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    try {
      const tmp = `${this.file}.tmp`
      writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8')
      renameSync(tmp, this.file)
    } catch (err) {
      console.error('[store] failed to save config', err)
    }
  }
}

let instance: Store | null = null
export function store(): Store {
  if (!instance) instance = new Store()
  return instance
}
