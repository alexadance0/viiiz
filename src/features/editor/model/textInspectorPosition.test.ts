import { expect, it } from 'vitest'
import { textInspectorPosition } from './textInspectorPosition'

it.each([
  [{ x: 300, y: 250, width: 80, height: 25 }, { width: 1440, height: 900 }],
  [{ x: 160, y: 700, width: 80, height: 25 }, { width: 390, height: 844 }],
  [{ x: 20, y: 160, width: 350, height: 30 }, { width: 390, height: 340 }],
])('keeps the panel on-screen without covering its label', (anchor, viewport) => {
  const panel = { width: 288, height: 400 }
  const placed = textInspectorPosition(anchor, panel, viewport)
  const height = Math.min(panel.height, placed.maxHeight)
  expect(placed.left).toBeGreaterThanOrEqual(0)
  expect(placed.left + panel.width).toBeLessThanOrEqual(viewport.width)
  expect(placed.top).toBeGreaterThanOrEqual(0)
  expect(placed.top + height).toBeLessThanOrEqual(viewport.height)
  expect(placed.left >= anchor.x + anchor.width || placed.left + panel.width <= anchor.x || placed.top >= anchor.y + anchor.height || placed.top + height <= anchor.y).toBe(true)
})
