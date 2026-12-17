import { globalShortcut } from 'electron'
import type { ShortcutResult } from '../shared/types'

let current: string | null = null
let handler: () => void = () => {}

export function setShortcutHandler(fn: () => void): void {
  handler = fn
}

function tryRegister(accel: string): boolean {
  try {
    return globalShortcut.register(accel, () => handler())
  } catch {
    return false
  }
}

/** Register (or replace) the global toggle shortcut. Empty string disables it. */
export function applyShortcut(accel: string): ShortcutResult {
  const prev = current
  if (prev) globalShortcut.unregister(prev)
  current = null
  if (!accel) return { ok: true }
  if (tryRegister(accel)) {
    current = accel
    return { ok: true }
  }
  if (prev && tryRegister(prev)) current = prev
  return { ok: false, error: `快捷键 ${accel} 注册失败，可能已被其它程序占用或格式无效` }
}

export function unregisterAll(): void {
  globalShortcut.unregisterAll()
  current = null
}
