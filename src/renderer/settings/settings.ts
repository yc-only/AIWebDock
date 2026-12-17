import type { AiEntry, AppState, Settings } from '../../shared/types'
import { api, h, iconBtn, iconEl, ICONS } from '../common/ui'

type FullState = AppState & { iconMap: Record<string, string | null>; platform: string }

const isMac = api.platform === 'darwin'
const listEl = document.getElementById('list') as HTMLDivElement
let state: FullState | null = null
let entries: AiEntry[] = []
const expanded = new Set<string>()
let saveTimer: number | null = null
let dragId: string | null = null

// ---------------- navigation ----------------
function showSection(sec: 'entries' | 'general' | 'add'): void {
  const target = sec === 'add' ? 'entries' : sec
  document.querySelectorAll<HTMLElement>('.nav').forEach((n) => n.classList.toggle('active', n.dataset.section === target))
  document.querySelectorAll<HTMLElement>('.sec').forEach((s) => s.classList.toggle('active', s.id === `sec-${target}`))
  if (sec === 'add') {
    const form = document.getElementById('add-form')!
    form.classList.remove('flash')
    void form.offsetWidth
    form.classList.add('flash')
    ;(document.getElementById('add-url') as HTMLInputElement).focus()
  }
}
document.querySelectorAll<HTMLElement>('.nav').forEach((n) =>
  n.addEventListener('click', () => showSection(n.dataset.section as 'entries' | 'general'))
)

function toast(msg: string): void {
  let t = document.querySelector('.toast') as HTMLDivElement | null
  if (!t) {
    t = h('div', { className: 'toast' })
    document.body.append(t)
  }
  t.textContent = msg
  t.classList.add('show')
  window.setTimeout(() => t!.classList.remove('show'), 1800)
}

// ---------------- entries ----------------
function scheduleSave(): void {
  if (saveTimer) window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    saveTimer = null
    void api.invoke('entries:save', entries.map((e, i) => ({ ...e, order: i })))
  }, 350)
}

function entryRow(e: AiEntry): HTMLElement {
  const row = h('div', {
    className: `entry${e.enabled ? '' : ' disabled'}${expanded.has(e.id) ? ' expanded' : ''}`,
    dataset: { id: e.id }
  })

  const grip = h('span', { className: 'grip', title: '拖动排序' })
  grip.innerHTML = ICONS.grip
  grip.addEventListener('mousedown', () => (row.draggable = true))
  row.addEventListener('dragstart', (ev) => {
    dragId = e.id
    row.classList.add('dragging')
    ev.dataTransfer!.effectAllowed = 'move'
    ev.dataTransfer!.setData('text/plain', e.id)
  })
  row.addEventListener('dragend', () => {
    row.draggable = false
    row.classList.remove('dragging')
    dragId = null
    listEl.querySelectorAll('.drop-before,.drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'))
  })
  row.addEventListener('dragover', (ev) => {
    if (!dragId || dragId === e.id) return
    ev.preventDefault()
    const r = row.getBoundingClientRect()
    const before = ev.clientY < r.top + r.height / 2
    row.classList.toggle('drop-before', before)
    row.classList.toggle('drop-after', !before)
  })
  row.addEventListener('dragleave', () => row.classList.remove('drop-before', 'drop-after'))
  row.addEventListener('drop', (ev) => {
    ev.preventDefault()
    if (!dragId || dragId === e.id) return
    const before = row.classList.contains('drop-before')
    const from = entries.findIndex((x) => x.id === dragId)
    const [moved] = entries.splice(from, 1)
    let to = entries.findIndex((x) => x.id === e.id)
    if (!before) to += 1
    entries.splice(to, 0, moved)
    dragId = null
    renderList()
    scheduleSave()
  })

  const iconSrc = e.icon || state?.iconMap[e.id] || null
  const name = h('input', { className: 'name', value: e.name, placeholder: '名称' })
  name.addEventListener('input', () => {
    e.name = name.value
    scheduleSave()
  })
  const url = h('input', { className: 'url', value: e.url, placeholder: 'https://' })
  url.addEventListener('change', () => {
    e.url = url.value.trim()
    scheduleSave()
  })

  const sw = h('label', { className: 'switch', title: '在面板中显示' })
  const cb = h('input', { type: 'checkbox', checked: e.enabled })
  cb.addEventListener('change', () => {
    e.enabled = cb.checked
    row.classList.toggle('disabled', !e.enabled)
    scheduleSave()
  })
  sw.append(cb, h('span'))

  const more = iconBtn(ICONS.gear, '更多设置', () => {
    if (expanded.has(e.id)) expanded.delete(e.id)
    else expanded.add(e.id)
    row.classList.toggle('expanded')
  }, 'more')

  row.append(
    h('div', { className: 'main' }, grip, iconEl(iconSrc, e.name, e.id, 24), name, url, e.builtin ? h('span', { className: 'badge', textContent: '内置' }) : null, sw, more)
  )

  // detail
  const iconUrl = h('input', {
    className: 'icon-url',
    placeholder: '自定义图标 URL（留空则自动使用网站图标）',
    value: e.icon && !e.icon.startsWith('data:') ? e.icon : e.icon ? '(本地图片)' : ''
  })
  iconUrl.addEventListener('change', () => {
    const v = iconUrl.value.trim()
    if (v === '(本地图片)') return
    e.icon = v || undefined
    scheduleSave()
    renderList()
  })
  const pick = h('button', { className: 'ghost', textContent: '选择本地图片…' })
  pick.addEventListener('click', async () => {
    const data = await api.invoke('icon:pick')
    if (data) {
      e.icon = data
      scheduleSave()
      renderList()
    }
  })
  const clearIcon = h('button', { className: 'ghost', textContent: '使用网站图标' })
  clearIcon.addEventListener('click', () => {
    e.icon = undefined
    scheduleSave()
    renderList()
  })
  const clearData = h('button', { className: 'ghost', textContent: '清除登录数据' })
  clearData.addEventListener('click', async () => {
    if (!confirm(`确定清除「${e.name}」的 Cookie、缓存和登录状态吗？`)) return
    await api.invoke('entries:clearData', e.id)
    toast('已清除登录数据')
  })
  const del = h('button', { className: 'ghost danger', textContent: '删除入口' })
  del.addEventListener('click', async () => {
    if (!confirm(`确定删除「${e.name}」吗？该入口的登录数据也会被清除。`)) return
    entries = entries.filter((x) => x.id !== e.id)
    renderList()
    await api.invoke('entries:delete', e.id)
  })
  row.append(h('div', { className: 'detail' }, iconUrl, pick, clearIcon, h('span', { className: 'grow' }), clearData, del))
  return row
}

function renderList(): void {
  listEl.innerHTML = ''
  for (const e of entries) listEl.append(entryRow(e))
}

document.getElementById('add-form')!.addEventListener('submit', async (ev) => {
  ev.preventDefault()
  const nameEl = document.getElementById('add-name') as HTMLInputElement
  const urlEl = document.getElementById('add-url') as HTMLInputElement
  const errEl = document.getElementById('add-error')!
  const res = await api.invoke('entries:add', { name: nameEl.value, url: urlEl.value })
  if (!res.ok) {
    errEl.textContent = res.error ?? '添加失败'
    return
  }
  errEl.textContent = ''
  nameEl.value = ''
  urlEl.value = ''
  toast('已添加')
})

document.getElementById('reset-builtins')!.addEventListener('click', async () => {
  await api.invoke('entries:resetBuiltins')
  toast('已恢复内置入口')
})

// ---------------- general ----------------
const shortcutEl = document.getElementById('shortcut') as HTMLInputElement
const shortcutErr = document.getElementById('shortcut-error')!

function displayAccel(a: string): string {
  if (!a) return '（未设置）'
  return a
    .replace('CommandOrControl', isMac ? '⌘' : 'Ctrl')
    .replace('Control', isMac ? '⌃' : 'Ctrl')
    .replace('Alt', isMac ? '⌥' : 'Alt')
    .replace('Shift', isMac ? '⇧' : 'Shift')
    .replace('Super', 'Win')
}

function keyName(e: KeyboardEvent): string | null {
  const c = e.code
  if (/^Key[A-Z]$/.test(c)) return c.slice(3)
  if (/^Digit[0-9]$/.test(c)) return c.slice(5)
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(c)) return c
  const map: Record<string, string> = {
    Space: 'Space',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    Enter: 'Enter',
    Tab: 'Tab',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    Insert: 'Insert',
    Delete: 'Delete'
  }
  return map[c] ?? null
}

let recording = false
shortcutEl.addEventListener('focus', () => {
  recording = true
  shortcutEl.classList.add('recording')
  shortcutEl.value = '请按下组合键…'
})
shortcutEl.addEventListener('blur', () => {
  recording = false
  shortcutEl.classList.remove('recording')
  shortcutEl.value = displayAccel(state?.settings.shortcut ?? '')
})
shortcutEl.addEventListener('keydown', async (e) => {
  if (!recording) return
  e.preventDefault()
  if (e.key === 'Escape') return shortcutEl.blur()
  if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
    await saveSettings({ shortcut: '' })
    return shortcutEl.blur()
  }
  const key = keyName(e)
  if (!key) return
  const mods: string[] = []
  if (isMac ? e.metaKey : e.ctrlKey) mods.push('CommandOrControl')
  if (isMac && e.ctrlKey) mods.push('Control')
  if (!isMac && e.metaKey) mods.push('Super')
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')
  if (!mods.length && !/^F\d+$/.test(key)) {
    shortcutErr.textContent = '请至少包含一个修饰键（Ctrl / Alt / Shift）'
    return
  }
  const accel = [...mods, key].join('+')
  await saveSettings({ shortcut: accel })
  shortcutEl.blur()
})

async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const res = await api.invoke('settings:update', patch)
  shortcutErr.textContent = res.ok ? '' : (res.error ?? '保存失败')
}

for (const id of ['autoLaunch', 'ballAlwaysOnTop', 'dockAlwaysOnTop'] as const) {
  const el = document.getElementById(id) as HTMLInputElement
  el.addEventListener('change', () => void saveSettings({ [id]: el.checked }))
}
const themeEl = document.getElementById('theme') as HTMLSelectElement
themeEl.addEventListener('change', () => void saveSettings({ theme: themeEl.value as Settings['theme'] }))
const sortEl = document.getElementById('panelSort') as HTMLSelectElement
sortEl.addEventListener('change', () => void saveSettings({ panelSort: sortEl.value as Settings['panelSort'] }))
const opacityEl = document.getElementById('ballOpacity') as HTMLInputElement
opacityEl.addEventListener('input', () => void saveSettings({ ballOpacity: Number(opacityEl.value) }))

function renderGeneral(s: Settings): void {
  if (!recording) shortcutEl.value = displayAccel(s.shortcut)
  ;(document.getElementById('autoLaunch') as HTMLInputElement).checked = s.autoLaunch
  ;(document.getElementById('ballAlwaysOnTop') as HTMLInputElement).checked = s.ballAlwaysOnTop
  ;(document.getElementById('dockAlwaysOnTop') as HTMLInputElement).checked = s.dockAlwaysOnTop
  themeEl.value = s.theme
  sortEl.value = s.panelSort
  if (document.activeElement !== opacityEl) opacityEl.value = String(s.ballOpacity)
}

// ---------------- sync ----------------
async function load(): Promise<void> {
  const s = await api.invoke('state:get')
  state = s
  renderGeneral(s.settings)
  const editing = listEl.contains(document.activeElement) || dragId !== null || saveTimer !== null
  if (!editing) {
    entries = [...s.entries].sort((a, b) => a.order - b.order).map((e) => ({ ...e }))
    renderList()
  }
}

api.on('state:changed', () => void load())
api.on('settings:section', (sec) => showSection(sec))
showSection('entries')
void load()
