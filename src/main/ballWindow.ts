import { BrowserWindow, screen } from 'electron'
import type { BallPos, BallUiState, Rect } from '../shared/types'
import { BALL_SIZE, clampToArea, computeSnap, tuckedPosition, type Point } from '../shared/geometry'
import { store } from './store'
import { iconFor } from './favicon'
import { loadPage, preloadPath } from './env'

const DRAG_THRESHOLD = 4
const TUCK_DELAY = 900

class BallWindow {
  private win: BrowserWindow | null = null
  private dragTimer: NodeJS.Timeout | null = null
  private dragStart: { cursor: Point; win: Point } | null = null
  private dragged = false
  private tucked = false
  private hovered = false
  private tuckTimer: NodeJS.Timeout | null = null
  /** Returns true while something (e.g. the panel) wants the ball to stay expanded. */
  holdOpen: () => boolean = () => false

  window(): BrowserWindow | null {
    return this.win && !this.win.isDestroyed() ? this.win : null
  }

  private defaultPos(): Point {
    const wa = screen.getPrimaryDisplay().workArea
    return { x: wa.x + wa.width - BALL_SIZE - 24, y: wa.y + Math.round(wa.height * 0.62) }
  }

  private workAreaFor(p: Point): Rect {
    return screen.getDisplayNearestPoint({ x: Math.round(p.x + BALL_SIZE / 2), y: Math.round(p.y + BALL_SIZE / 2) }).workArea
  }

  /** The un-tucked rectangle of the ball (used for anchoring the panel). */
  anchorRect(): Rect {
    const p = store().get().ballPos ?? this.defaultPos()
    return { x: p.x, y: p.y, width: BALL_SIZE, height: BALL_SIZE }
  }

  create(): void {
    const s = store().get()
    const pos = this.normalize(s.ballPos ?? { ...this.defaultPos(), docked: null })
    store().update((st) => (st.ballPos = pos), true)

    const win = new BrowserWindow({
      width: BALL_SIZE,
      height: BALL_SIZE,
      x: pos.x,
      y: pos.y,
      frame: false,
      transparent: true,
      resizable: false,
      movable: true,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      hasShadow: false,
      focusable: true,
      show: false,
      alwaysOnTop: s.settings.ballAlwaysOnTop,
      title: 'AIWebDock Ball',
      webPreferences: {
        preload: preloadPath(),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    })
    this.win = win
    this.applyAlwaysOnTop(s.settings.ballAlwaysOnTop)
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    loadPage(win.webContents, 'ball')
    win.once('ready-to-show', () => {
      win.showInactive()
      this.scheduleTuck()
    })
    win.on('blur', () => this.resetDrag())
    win.on('closed', () => {
      this.resetDrag()
      this.win = null
    })

    screen.on('display-metrics-changed', () => this.revalidate())
    screen.on('display-removed', () => this.revalidate())
  }

  applyAlwaysOnTop(v: boolean): void {
    const w = this.window()
    if (!w) return
    if (v) w.setAlwaysOnTop(true, 'screen-saver')
    else w.setAlwaysOnTop(false)
  }

  private setPos(p: Point): void {
    this.window()?.setBounds({ x: Math.round(p.x), y: Math.round(p.y), width: BALL_SIZE, height: BALL_SIZE })
  }

  /** Clamp a saved position into the current displays, keeping its dock side. */
  private normalize(bp: BallPos): BallPos {
    const area = this.workAreaFor(bp)
    const c = clampToArea(bp, BALL_SIZE, area)
    if (bp.docked === 'left') c.x = area.x
    else if (bp.docked === 'right') c.x = area.x + area.width - BALL_SIZE
    else if (bp.docked === 'top') c.y = area.y
    return { x: c.x, y: c.y, docked: bp.docked ?? null }
  }

  private revalidate(): void {
    const pos = this.normalize(store().get().ballPos ?? { ...this.defaultPos(), docked: null })
    store().update((s) => (s.ballPos = pos), true)
    this.tucked = false
    this.setPos(pos)
    this.scheduleTuck()
  }

  resetDrag(): void {
    if (this.dragTimer) clearInterval(this.dragTimer)
    this.dragTimer = null
    this.dragStart = null
    this.dragged = false
  }

  // ---------- drag ----------
  dragPhase(phase: 'start' | 'move' | 'end'): boolean {
    const w = this.window()
    if (!w) {
      this.resetDrag()
      return false
    }
    if (phase === 'start') {
      this.cancelTuck()
      if (this.tucked) this.untuck()
      const [x, y] = w.getPosition()
      this.dragStart = { cursor: screen.getCursorScreenPoint(), win: { x, y } }
      this.dragged = false
      if (this.dragTimer) clearInterval(this.dragTimer)
      this.dragTimer = setInterval(() => this.dragTick(), 16)
      return false
    }
    if (phase === 'move') {
      this.dragTick()
      return this.dragged
    }
    // end
    const wasDragged = this.dragged
    this.resetDrag()
    if (wasDragged) {
      const [x, y] = w.getPosition()
      const snap = computeSnap({ x, y }, BALL_SIZE, this.workAreaFor({ x, y }))
      this.setPos(snap)
      store().update((s) => (s.ballPos = { x: snap.x, y: snap.y, docked: snap.docked }), true)
      this.pushState()
    }
    this.scheduleTuck()
    return wasDragged
  }

  private dragTick(): void {
    if (!this.dragStart) return
    if (!this.window()) return this.resetDrag()
    const c = screen.getCursorScreenPoint()
    const dx = c.x - this.dragStart.cursor.x
    const dy = c.y - this.dragStart.cursor.y
    if (!this.dragged && Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return
    this.dragged = true
    this.setPos({ x: this.dragStart.win.x + dx, y: this.dragStart.win.y + dy })
  }

  isDragging(): boolean {
    return this.dragStart !== null
  }

  // ---------- edge tuck ----------
  setHover(inside: boolean): void {
    this.hovered = inside
    if (inside) {
      this.cancelTuck()
      if (this.tucked) this.untuck()
    } else {
      this.scheduleTuck()
    }
  }

  private cancelTuck(): void {
    if (this.tuckTimer) clearTimeout(this.tuckTimer)
    this.tuckTimer = null
  }

  scheduleTuck(): void {
    this.cancelTuck()
    const bp = store().get().ballPos
    if (!bp?.docked) return
    this.tuckTimer = setTimeout(() => {
      if (this.hovered || this.isDragging() || this.holdOpen()) return this.scheduleTuck()
      this.tuck()
    }, TUCK_DELAY)
  }

  private tuck(): void {
    const bp = store().get().ballPos
    if (!bp?.docked || this.tucked) return
    this.tucked = true
    this.setPos(tuckedPosition(bp, bp.docked, BALL_SIZE, this.workAreaFor(bp)))
    this.pushState()
  }

  untuck(): void {
    const bp = store().get().ballPos
    if (!bp || !this.tucked) return
    this.tucked = false
    this.setPos(bp)
    this.pushState()
  }

  // ---------- state ----------
  uiState(): BallUiState {
    const s = store().get()
    const recent = s.recent.map((id) => s.entries.find((e) => e.id === id)).find((e) => e && e.enabled)
    return {
      iconSrc: recent ? iconFor(recent) : null,
      name: recent?.name ?? null,
      opacity: s.settings.ballOpacity,
      docked: this.tucked ? (s.ballPos?.docked ?? null) : null
    }
  }

  pushState(): void {
    const w = this.window()
    if (w && !w.webContents.isDestroyed()) w.webContents.send('ball:state', this.uiState())
  }

  show(): void {
    const w = this.window()
    if (!w) return
    w.showInactive()
    if (this.tucked) this.untuck()
    this.scheduleTuck()
  }
}

export const ball = new BallWindow()
