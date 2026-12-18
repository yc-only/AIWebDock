import type { BallUiState } from '../../shared/types'
import { api, iconEl, ICONS } from '../common/ui'

const ballEl = document.getElementById('ball') as HTMLDivElement
const DBL_MS = 260

let pointerDown = false
let activePointerId: number | null = null
let clickTimer: number | null = null
let lastKey = ''

function render(s: BallUiState): void {
  ballEl.style.opacity = String(s.opacity)
  const key = `${s.iconSrc ?? ''}|${s.name ?? ''}`
  if (key === lastKey) return
  lastKey = key
  ballEl.innerHTML = ''
  if (s.name) {
    ballEl.appendChild(iconEl(s.iconSrc, s.name, s.name, 28))
    ballEl.title = `${s.name}\n单击：选择 AI　双击：打开 ${s.name}　右键：菜单`
  } else {
    ballEl.innerHTML = ICONS.spark.replace('<svg', '<svg class="spark"')
    ballEl.title = '单击：选择 AI　双击：打开最近　右键：菜单'
  }
}

function handleClick(): void {
  if (clickTimer !== null) {
    window.clearTimeout(clickTimer)
    clickTimer = null
    void api.invoke('ball:dblclick')
    return
  }
  clickTimer = window.setTimeout(() => {
    clickTimer = null
    void api.invoke('ball:click')
  }, DBL_MS)
}

function releaseCapture(): void {
  if (activePointerId === null) return
  try {
    if (ballEl.hasPointerCapture(activePointerId)) ballEl.releasePointerCapture(activePointerId)
  } catch {
    /* ignore */
  }
  activePointerId = null
}

async function endDrag(triggerClick: boolean): Promise<void> {
  if (!pointerDown) return
  pointerDown = false
  releaseCapture()
  ballEl.classList.remove('pressed')
  const dragged = await api.invoke('ball:drag', 'end')
  if (triggerClick && !dragged) handleClick()
}

ballEl.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return
  pointerDown = true
  activePointerId = e.pointerId
  ballEl.classList.add('pressed')
  try {
    ballEl.setPointerCapture(e.pointerId)
  } catch {
    /* ignore */
  }
  void api.invoke('ball:drag', 'start')
})

window.addEventListener('pointermove', () => {
  if (pointerDown) void api.invoke('ball:drag', 'move')
})

window.addEventListener('pointerup', (e) => {
  if (e.button !== 0) return
  void endDrag(true)
})

ballEl.addEventListener('lostpointercapture', () => void endDrag(false))
window.addEventListener('pointercancel', () => void endDrag(false))
window.addEventListener('blur', () => void endDrag(false))

window.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  if (clickTimer !== null) {
    window.clearTimeout(clickTimer)
    clickTimer = null
  }
  void endDrag(false)
  void api.invoke('ball:contextmenu')
})

document.addEventListener('mouseenter', () => void api.invoke('ball:hover', true))
document.addEventListener('mouseleave', () => void api.invoke('ball:hover', false))

api.on('ball:state', render)
void api.invoke('ball:get').then(render)
