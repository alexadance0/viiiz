import { expect, it } from 'vitest'
import { upcomingRootDelay, upcomingTileGrid } from './upcomingLogoTiming'
import { getUpcomingRootPixels } from './upcomingRootPixels'

it('grows every root one adjacent cell at a time without duplicated tiles', () => {
  const seeds = [[662, 337], [966, 337], [1118, 337], [852, 598], [662, 598], [966, 598]] as const
  const pixels = getUpcomingRootPixels({
    topLeft: seeds[0][0], topCenter: seeds[1][0], topRight: seeds[2][0], bottomLeft: seeds[3][0], bottomCenter: seeds[4][0], bottomRight: seeds[5][0],
  })
  const delays = new Map(pixels.map(({ x, y, delay }) => [`${x}:${y}`, delay]))
  expect(delays.size).toBe(pixels.length)
  expect(Math.min(...delays.values())).toBe(upcomingRootDelay)
  expect(seeds.every(([x, y]) => delays.get(`${x}:${y}`) === upcomingRootDelay)).toBe(true)
  expect(delays.has('738:-81')).toBe(true)
  expect(delays.has('814:1016')).toBe(true)
  for (const removed of ['852:337', '890:337', '928:337', '776:598', '814:598']) expect(delays.has(removed)).toBe(false)
  const firstInterval = delays.get('662:299')! - delays.get('662:337')!
  const lastInterval = delays.get('738:-81')! - delays.get('738:-43')!
  expect(firstInterval).toBeLessThan(lastInterval)
  const pitch = upcomingTileGrid.pitch
  const edges = pixels.reduce((sum, { x, y }) => sum + Number(delays.has(`${x + pitch}:${y}`)) + Number(delays.has(`${x}:${y + pitch}`)), 0)
  expect(edges).toBe(pixels.length - seeds.length)
  let terminals = 0
  for (const { x, y, delay } of pixels) {
    if (seeds.some(([seedX, seedY]) => x === seedX && y === seedY)) continue
    const neighbors = [[x - pitch, y], [x + pitch, y], [x, y - pitch], [x, y + pitch]]
    if (neighbors.filter(([neighborX, neighborY]) => delays.has(`${neighborX}:${neighborY}`)).length === 1) terminals++
    expect(neighbors.some(([neighborX, neighborY]) => (delays.get(`${neighborX}:${neighborY}`) ?? Infinity) < delay)).toBe(true)
  }
  expect(terminals).toBeGreaterThanOrEqual(24)
  const bases = pixels.filter(({ distance }) => distance === 0)
  const tips = pixels.filter(({ distance }) => distance >= 20)
  expect(Math.min(...bases.map(({ fillOpacity }) => fillOpacity))).toBeGreaterThan(0.5)
  expect(Math.min(...tips.map(({ fillOpacity }) => fillOpacity))).toBeLessThan(0.23)
  const outerFlecks = pixels.filter(({ distance, fillOpacity }) => distance >= 12 && fillOpacity - (0.12 + 0.43 * 2 ** (-distance / 9)) > 0.15)
  expect(outerFlecks.length).toBeGreaterThan(3)
})
