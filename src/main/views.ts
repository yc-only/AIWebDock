import type { EntryView } from '../shared/types'
import { sortEntries } from '../shared/logic'
import { store } from './store'
import { iconFor } from './favicon'
import { dock } from './dockWindow'

export function entryViews(): EntryView[] {
  const s = store().get()
  const enabled = s.entries.filter((e) => e.enabled)
  return sortEntries(enabled, s.recent, s.settings.panelSort).map((e) => ({
    ...e,
    iconSrc: iconFor(e),
    open: dock.hasTab(e.id),
    active: dock.activeId() === e.id && dock.isVisible()
  }))
}

export function iconMap(): Record<string, string | null> {
  const map: Record<string, string | null> = {}
  for (const e of store().get().entries) map[e.id] = iconFor(e)
  return map
}
