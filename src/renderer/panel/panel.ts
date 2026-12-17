import type { EntryView } from '../../shared/types'
import { api, h, iconEl } from '../common/ui'

const panelEl = document.getElementById('panel') as HTMLDivElement
const grid = document.getElementById('grid') as HTMLDivElement
const hint = document.getElementById('hint') as HTMLSpanElement
const COLS = 3

let entries: EntryView[] = []
let sel = 0

function render(list: EntryView[]): void {
  entries = list
  grid.innerHTML = ''
  if (!list.length) {
    grid.append(h('div', { className: 'empty', textContent: '没有启用的 AI 入口，点击下方“添加入口”或在设置中启用。' }))
  }
  list.forEach((e, i) => {
    const btn = h(
      'button',
      { className: `item${e.open ? ' open' : ''}${e.active ? ' active' : ''}`, title: `${e.name}\n${e.url}` },
      iconEl(e.iconSrc, e.name, e.id, 34),
      h('span', { className: 'name', textContent: e.name }),
      e.open ? h('span', { className: 'dot', title: e.active ? '当前窗口' : '已打开' }) : null
    )
    btn.addEventListener('click', () => void api.invoke('entry:open', e.id))
    btn.addEventListener('mouseenter', () => setSel(i, false))
    grid.append(btn)
  })
  hint.textContent = list.some((e) => e.open) ? '● 已打开' : ''
  sel = Math.min(sel, Math.max(0, list.length - 1))
  updateSel()
  reportHeight()
}

function setSel(i: number, scroll = true): void {
  sel = Math.max(0, Math.min(entries.length - 1, i))
  updateSel(scroll)
}

function updateSel(scroll = true): void {
  Array.from(grid.querySelectorAll('.item')).forEach((el, i) => {
    el.classList.toggle('sel', i === sel)
    if (i === sel && scroll) (el as HTMLElement).scrollIntoView({ block: 'nearest' })
  })
}

function reportHeight(): void {
  requestAnimationFrame(() => {
    void api.invoke('panel:resize', panelEl.getBoundingClientRect().height + 12)
  })
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return void api.invoke('panel:hide')
  if (!entries.length) return
  if (e.key === 'ArrowRight') setSel(sel + 1)
  else if (e.key === 'ArrowLeft') setSel(sel - 1)
  else if (e.key === 'ArrowDown') setSel(sel + COLS)
  else if (e.key === 'ArrowUp') setSel(sel - COLS)
  else if (e.key === 'Enter') void api.invoke('entry:open', entries[sel].id)
  else if (/^[1-9]$/.test(e.key) && entries[Number(e.key) - 1]) void api.invoke('entry:open', entries[Number(e.key) - 1].id)
  else return
  e.preventDefault()
})

document.getElementById('add')!.addEventListener('click', () => void api.invoke('settings:open', 'add'))
document.getElementById('settings')!.addEventListener('click', () => void api.invoke('settings:open', 'entries'))

new ResizeObserver(reportHeight).observe(panelEl)

api.on('panel:entries', render)
api.on('panel:focus', () => {
  sel = 0
  updateSel()
  panelEl.style.animation = 'none'
  void panelEl.offsetWidth
  panelEl.style.animation = ''
})
void api.invoke('panel:entries').then(render)
