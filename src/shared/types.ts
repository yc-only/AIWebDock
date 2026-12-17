export interface AiEntry {
  /** Stable id, also used as session partition suffix: persist:ai-<id> */
  id: string
  name: string
  url: string
  /** Custom icon: http(s) URL or data URL. Empty = auto favicon / letter avatar */
  icon?: string
  enabled: boolean
  /** Manual order (ascending) */
  order: number
  builtin: boolean
}

export type PanelSort = 'recent' | 'manual'
export type ThemeMode = 'system' | 'light' | 'dark'

export interface Settings {
  shortcut: string
  autoLaunch: boolean
  ballAlwaysOnTop: boolean
  dockAlwaysOnTop: boolean
  panelSort: PanelSort
  /** 0.3 - 1 */
  ballOpacity: number
  theme: ThemeMode
}

export type DockSide = 'left' | 'right' | 'top' | null

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface BallPos {
  x: number
  y: number
  docked: DockSide
}

export interface AppState {
  version: 1
  entries: AiEntry[]
  settings: Settings
  /** Recently used entry ids, newest first */
  recent: string[]
  ballPos?: BallPos
  dockBounds?: Rect
  openTabs: string[]
  activeTab?: string
  /** Builtin entry ids the user deleted (so migrations don't re-add them) */
  removedBuiltins?: string[]
}

/** Entry as presented to renderers (with resolved icon) */
export interface EntryView extends AiEntry {
  iconSrc: string | null
  open: boolean
  active: boolean
}

export interface TabInfo {
  id: string
  name: string
  iconSrc: string | null
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
}

export interface DockUiState {
  tabs: TabInfo[]
  activeTab: string | null
  alwaysOnTop: boolean
  platform: string
}

export interface BallUiState {
  iconSrc: string | null
  name: string | null
  opacity: number
  docked: DockSide
}

export interface ShortcutResult {
  ok: boolean
  error?: string
}
