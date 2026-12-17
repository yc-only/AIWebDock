import type {
  AiEntry,
  AppState,
  BallUiState,
  DockUiState,
  EntryView,
  Settings,
  ShortcutResult
} from './types'

/** Renderer -> main request/response channels. */
export interface InvokeMap {
  // ball
  'ball:get': () => BallUiState
  /** Returns true if the pointer actually dragged the ball (for 'end': whether it was a drag) */
  'ball:drag': (phase: 'start' | 'move' | 'end') => boolean
  'ball:click': () => void
  'ball:dblclick': () => void
  'ball:contextmenu': () => void
  'ball:hover': (inside: boolean) => void
  // panel
  'panel:entries': () => EntryView[]
  'panel:hide': () => void
  'panel:resize': (height: number) => void
  // shared actions
  'entry:open': (id: string) => void
  'settings:open': (section?: 'entries' | 'general' | 'add') => void
  // dock toolbar
  'dock:get': () => DockUiState
  'dock:switch': (id: string) => void
  'dock:closeTab': (id: string) => void
  'dock:nav': (action: 'back' | 'forward' | 'reload' | 'home') => void
  'dock:toggleTop': () => void
  'dock:collapse': () => void
  'dock:showPanel': () => void
  'dock:winctl': (action: 'minimize' | 'maximize' | 'close') => void
  // settings
  'state:get': () => AppState & { iconMap: Record<string, string | null>; platform: string }
  'entries:save': (entries: AiEntry[]) => void
  'entries:add': (input: { name: string; url: string; icon?: string }) => { ok: boolean; error?: string; id?: string }
  'entries:delete': (id: string) => void
  'entries:clearData': (id: string) => void
  'entries:resetBuiltins': () => void
  'settings:update': (patch: Partial<Settings>) => ShortcutResult
  'icon:pick': () => string | null
}

/** Main -> renderer push events. */
export interface EventMap {
  'ball:state': BallUiState
  'panel:entries': EntryView[]
  'panel:focus': null
  'dock:state': DockUiState
  'state:changed': null
  'settings:section': 'entries' | 'general' | 'add'
}

export type InvokeChannel = keyof InvokeMap
export type EventChannel = keyof EventMap

export const INVOKE_CHANNELS: InvokeChannel[] = [
  'ball:get',
  'ball:drag',
  'ball:click',
  'ball:dblclick',
  'ball:contextmenu',
  'ball:hover',
  'panel:entries',
  'panel:hide',
  'panel:resize',
  'entry:open',
  'settings:open',
  'dock:get',
  'dock:switch',
  'dock:closeTab',
  'dock:nav',
  'dock:toggleTop',
  'dock:collapse',
  'dock:showPanel',
  'dock:winctl',
  'state:get',
  'entries:save',
  'entries:add',
  'entries:delete',
  'entries:clearData',
  'entries:resetBuiltins',
  'settings:update',
  'icon:pick'
]

export const EVENT_CHANNELS: EventChannel[] = [
  'ball:state',
  'panel:entries',
  'panel:focus',
  'dock:state',
  'state:changed',
  'settings:section'
]

export interface DockApi {
  invoke<C extends InvokeChannel>(
    channel: C,
    ...args: Parameters<InvokeMap[C]>
  ): Promise<Awaited<ReturnType<InvokeMap[C]>>>
  on<C extends EventChannel>(channel: C, cb: (payload: EventMap[C]) => void): () => void
  platform: string
}
