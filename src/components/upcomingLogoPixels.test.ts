import { expect, it } from 'vitest'
import { polygonDistance } from '../features/chart-types/map/labelPlacement'
import { getUpcomingLogoPixels } from './upcomingLogoPixels'

it('keeps cells covering either symbol and preserves the authored gradient and timing', () => {
  const pixels = getUpcomingLogoPixels()
  const retained = new Set(pixels.map((pixel) => pixel.index))
  const outline = [[[620, 162.18], [693, 74.42], [693, 479.89], [871, 265.89], [871, 762.82], [798, 850.58], [798, 457.11], [620, 671.11]]]
  for (let index = 0; index < 936; index++) {
    const x = 620 + index % 26 * 22, y = 74 + Math.floor(index / 26) * 22
    const visible = [0, 5, 10, 15, 20].some((dx) => [0, 5, 10, 15, 20].some((dy) =>
      [0, 314].some((offset) => polygonDistance([x + dx - offset, y + dy], outline) >= 0)))
    if (visible) expect(retained.has(index), `visible cell ${index}`).toBe(true)
  }
  expect(pixels.length).toBeLessThan(700)
  const center = pixels.find((pixel) => pixel.index === 473)
  expect(center).toMatchObject({ index: 473, x: 730, y: 470, delay: 2421 })
  expect(center?.opacity).toBeCloseTo(0.6516147648845834, 14)
})
