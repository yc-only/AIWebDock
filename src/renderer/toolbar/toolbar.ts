import type { DockUiState } from '../../shared/types'
import { api, h, iconBtn, iconEl, ICONS } from '../common/ui'

const tabsEl = document.getElementById('tabs') as HTMLDivElement
const actionsEl = document.getElementById('actions') as HTMLDivElement
const emptyEl = document.getElementById('empty') as HTMLElement
const isMac = api.platform === 'darwin'
if (isMac) document.body.classList.add('mac')

const back = iconBtn(ICONS.back, '后退 (Alt+←)', () => void api.invoke('dock:nav', 'back'))
const forward = iconBtn(ICONS.forward, '前进 (Alt+→)', () => void api.invoke('dock:nav', 'forward'))
const reload = iconBtn(ICONS.reload, '刷新 (F5)', () => void api.invoke('dock:nav', 'reload'))
const home = iconBtn(ICONS.home, '回到入口首页', () => void api.invoke('dock:nav', 'home'))
const pin = iconBtn(ICONS.pin, '窗口置顶', () => void api.invoke('dock:toggleTop'))
const collapse = iconBtn(ICONS.collapse, '收起到悬浮球', () => void api.invoke('dock:collapse'))

actionsEl.append(back, forward, reload, home, h('span', { className: 'sep' }), pin, collapse)
if (!isMac) {
  actionsEl.append(
    h('span', { className: 'sep' }),
    iconBtn(ICONS.min, '最小化（回到悬浮球）', () => void api.invoke('dock:winctl', 'minimize'), 'winctl'),
    iconBtn(ICONS.max, '最大化', () => void api.invoke('dock:winctl', 'maximize'), 'winctl'),
    iconBtn(ICONS.close, '关闭（回到悬浮球）', () => void api.invoke('dock:winctl', 'close'), 'winctl close')
  )
}

function render(s: DockUiState): void {
  tabsEl.innerHTML = ''
  for (const t of s.tabs) {
    const close = iconBtn(ICONS.close, '关闭标签 (Ctrl+W)', (e) => {
      e.stopPropagation()
      void api.invoke('dock:closeTab', t.id)
    }, 'x')
    const tab = h(
      'button',
      {
        className: `tab${t.id === s.activeTab ? ' active' : ''}${t.loading ? ' loading' : ''}`,
        title: t.title ? `${t.name} — ${t.title}` : t.name
      },
      iconEl(t.iconSrc, t.name, t.id, 18),
      h('span', { className: 'name', textContent: t.name }),
      close
    )
    tab.addEventListener('click', () => void api.invoke('dock:switch', t.id))
    tab.addEventListener('auxclick', (e) => {
      if (e.button === 1) void api.invoke('dock:closeTab', t.id)
    })
    tabsEl.append(tab)
  }
  const add = iconBtn(ICONS.plus, '打开其它 AI', () => void api.invoke('dock:showPanel'), 'add-btn')
  tabsEl.append(add)
  tabsEl.querySelector('.tab.active')?.scrollIntoView({ inline: 'nearest' })

  const active = s.tabs.find((t) => t.id === s.activeTab)
  back.disabled = !active?.canGoBack
  forward.disabled = !active?.canGoForward
  reload.disabled = !active
  home.disabled = !active
  pin.classList.toggle('on', s.alwaysOnTop)
  pin.title = s.alwaysOnTop ? '取消置顶' : '窗口置顶'
  emptyEl.classList.toggle('hidden', s.tabs.length > 0)
}

document.getElementById('pick')!.addEventListener('click', () => void api.invoke('dock:showPanel'))

api.on('dock:state', render)
void api.invoke('dock:get').then(render)
