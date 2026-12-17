import type { AiEntry, AppState, Settings } from './types'

type Seed = Omit<AiEntry, 'order' | 'builtin'>

const SEEDS: Seed[] = [
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/', enabled: true },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai/new', enabled: true },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/app', enabled: true },
  { id: 'deepseek', name: 'DeepSeek', url: 'https://chat.deepseek.com/', enabled: true },
  { id: 'kimi', name: 'Kimi', url: 'https://www.kimi.com/', enabled: true },
  { id: 'doubao', name: '豆包', url: 'https://www.doubao.com/chat/', enabled: true },
  { id: 'qwen', name: '通义千问', url: 'https://www.tongyi.com/', enabled: false },
  { id: 'grok', name: 'Grok', url: 'https://grok.com/', enabled: false },
  { id: 'perplexity', name: 'Perplexity', url: 'https://www.perplexity.ai/', enabled: false },
  { id: 'copilot', name: 'Copilot', url: 'https://copilot.microsoft.com/', enabled: false }
]

export const DEFAULT_ENTRIES: AiEntry[] = SEEDS.map((s, i) => ({ ...s, order: i, builtin: true }))

export const DEFAULT_SETTINGS: Settings = {
  shortcut: 'CommandOrControl+Shift+Space',
  autoLaunch: false,
  ballAlwaysOnTop: true,
  dockAlwaysOnTop: false,
  panelSort: 'recent',
  ballOpacity: 0.85,
  theme: 'system'
}

export const RECENT_LIMIT = 20

export function createDefaultState(): AppState {
  return {
    version: 1,
    entries: DEFAULT_ENTRIES.map((e) => ({ ...e })),
    settings: { ...DEFAULT_SETTINGS },
    recent: [],
    openTabs: [],
    removedBuiltins: []
  }
}
