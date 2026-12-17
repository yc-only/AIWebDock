import { describe, expect, it } from 'vitest'
import { computeSnap, panelPosition, tuckedPosition, BALL_SIZE, PEEK_RATIO } from '../src/shared/geometry'

const area = { x: 0, y: 0, width: 1920, height: 1040 }

describe('computeSnap', () => {
  it('snaps to the left edge when close', () => {
    expect(computeSnap({ x: 10, y: 300 }, BALL_SIZE, area)).toEqual({ x: 0, y: 300, docked: 'left' })
  })
  it('snaps to the right edge when close', () => {
    const r = computeSnap({ x: 1920 - BALL_SIZE - 12, y: 300 }, BALL_SIZE, area)
    expect(r).toEqual({ x: 1920 - BALL_SIZE, y: 300, docked: 'right' })
  })
  it('snaps to the top edge when close', () => {
    expect(computeSnap({ x: 800, y: 5 }, BALL_SIZE, area)).toEqual({ x: 800, y: 0, docked: 'top' })
  })
  it('does not snap in the middle', () => {
    expect(computeSnap({ x: 800, y: 500 }, BALL_SIZE, area)).toEqual({ x: 800, y: 500, docked: null })
  })
  it('clamps positions outside the work area', () => {
    const r = computeSnap({ x: -300, y: 5000 }, BALL_SIZE, area)
    expect(r.x).toBe(0)
    expect(r.y).toBe(1040 - BALL_SIZE)
    expect(r.docked).toBe('left')
  })
  it('works with a secondary display offset', () => {
    const second = { x: 1920, y: -200, width: 1280, height: 1000 }
    const r = computeSnap({ x: 1925, y: 100 }, BALL_SIZE, second)
    expect(r).toEqual({ x: 1920, y: 100, docked: 'left' })
  })
})

describe('tuckedPosition', () => {
  const hidden = Math.round(BALL_SIZE * (1 - PEEK_RATIO))
  it('moves mostly off-screen to the left', () => {
    expect(tuckedPosition({ x: 0, y: 200 }, 'left', BALL_SIZE, area)).toEqual({ x: -hidden, y: 200 })
  })
  it('moves mostly off-screen to the right', () => {
    expect(tuckedPosition({ x: 1920 - BALL_SIZE, y: 200 }, 'right', BALL_SIZE, area)).toEqual({
      x: 1920 - BALL_SIZE + hidden,
      y: 200
    })
  })
  it('moves up for top', () => {
    expect(tuckedPosition({ x: 500, y: 0 }, 'top', BALL_SIZE, area)).toEqual({ x: 500, y: -hidden })
  })
  it('keeps position when not docked', () => {
    expect(tuckedPosition({ x: 5, y: 6 }, null, BALL_SIZE, area)).toEqual({ x: 5, y: 6 })
  })
})

describe('panelPosition', () => {
  const panel = { width: 300, height: 260 }
  it('opens to the right of a ball on the left edge', () => {
    const p = panelPosition({ x: 0, y: 400, width: 56, height: 56 }, panel, area)
    expect(p.x).toBe(64)
  })
  it('opens to the left of a ball on the right edge', () => {
    const p = panelPosition({ x: 1920 - 56, y: 400, width: 56, height: 56 }, panel, area)
    expect(p.x).toBe(1920 - 56 - 8 - 300)
  })
  it('stays within the work area vertically', () => {
    const p = panelPosition({ x: 0, y: 1000, width: 56, height: 56 }, panel, area)
    expect(p.y + panel.height).toBeLessThanOrEqual(1040)
    const q = panelPosition({ x: 0, y: -20, width: 56, height: 56 }, panel, area)
    expect(q.y).toBeGreaterThanOrEqual(0)
  })
})
