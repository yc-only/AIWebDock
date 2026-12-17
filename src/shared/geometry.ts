/** Pure geometry helpers for the floating ball (no electron imports). */
import type { DockSide, Rect } from './types'

export const BALL_SIZE = 56
export const SNAP_THRESHOLD = 24
/** Portion of the ball kept visible when tucked to an edge */
export const PEEK_RATIO = 0.36

export interface Point {
  x: number
  y: number
}

export function clampToArea(p: Point, size: number, area: Rect): Point {
  return {
    x: Math.min(Math.max(p.x, area.x), area.x + area.width - size),
    y: Math.min(Math.max(p.y, area.y), area.y + area.height - size)
  }
}

/** After a drag ends: clamp into the work area and snap to a near edge. */
export function computeSnap(
  p: Point,
  size: number,
  area: Rect,
  threshold = SNAP_THRESHOLD
): Point & { docked: DockSide } {
  const c = clampToArea(p, size, area)
  const left = c.x - area.x
  const right = area.x + area.width - size - c.x
  const top = c.y - area.y
  if (left <= threshold && left <= right) return { x: area.x, y: c.y, docked: 'left' }
  if (right <= threshold) return { x: area.x + area.width - size, y: c.y, docked: 'right' }
  if (top <= threshold) return { x: c.x, y: area.y, docked: 'top' }
  return { ...c, docked: null }
}

/** Position of a docked ball while tucked away (mostly outside the work area). */
export function tuckedPosition(p: Point, docked: DockSide, size: number, area: Rect): Point {
  const hidden = Math.round(size * (1 - PEEK_RATIO))
  switch (docked) {
    case 'left':
      return { x: area.x - hidden, y: p.y }
    case 'right':
      return { x: area.x + area.width - size + hidden, y: p.y }
    case 'top':
      return { x: p.x, y: area.y - hidden }
    default:
      return { x: p.x, y: p.y }
  }
}

/** Where to place a popup panel next to the ball, staying inside the work area. */
export function panelPosition(ball: Rect, panel: { width: number; height: number }, area: Rect, gap = 8): Point {
  const spaceRight = area.x + area.width - (ball.x + ball.width)
  const spaceLeft = ball.x - area.x
  let x: number
  if (spaceRight >= panel.width + gap) x = ball.x + ball.width + gap
  else if (spaceLeft >= panel.width + gap) x = ball.x - panel.width - gap
  else x = ball.x + ball.width / 2 - panel.width / 2
  let y = ball.y + ball.height / 2 - panel.height / 2
  // If horizontally centred over the ball, put it below / above instead.
  if (spaceRight < panel.width + gap && spaceLeft < panel.width + gap) {
    y = ball.y + ball.height + gap
    if (y + panel.height > area.y + area.height) y = ball.y - panel.height - gap
  }
  const c = clampToArea({ x, y }, 0, { ...area, width: area.width - panel.width, height: area.height - panel.height })
  return { x: Math.round(c.x), y: Math.round(c.y) }
}
