import { FLOW_SYMBOLS } from './symbolGrid'
import { upcomingRootDelay, upcomingTileGrid } from './upcomingLogoTiming'

type Point = readonly [number, number]

interface RootPixel {
  x: number
  y: number
  symbol: string
  delay: number
  distance: number
  fillOpacity: number
  symbolOpacity: number
}

interface RootOrigins {
  topLeft: number
  topCenter: number
  topRight: number
  bottomLeft: number
  bottomCenter: number
  bottomRight: number
}

export function getUpcomingRootPixels(origins: RootOrigins) {
  const pixels = new Map<string, RootPixel>()
  const { pitch, x: gridX, topY, bottomY } = upcomingTileGrid
  const columnAt = (x: number) => Math.round((x - gridX) / pitch)

  function bank(edgeY: number, direction: -1 | 1) {
    return (path: readonly Point[]) => {
      let [column, row] = path[0]
      const junction = pixels.get(`${column}:${edgeY + direction * row * pitch}`)
      let delay = junction ? junction.delay + 16 : upcomingRootDelay
      let distance = junction?.distance ?? 0
      const place = () => {
        const y = edgeY + direction * row * pitch
        const key = `${column}:${y}`
        if (pixels.has(key)) return
        const nearLetter = 2 ** (-distance / 9)
        const seed = Math.imul(column + 1, 0x45d9f3b) ^ Math.imul(y + 1, 0x9e3779b1)
        const noise = (Math.imul(seed ^ (seed >>> 16), 0x85ebca6b) >>> 24) / 255
        const darkTile = noise > 0.8
        const fleck = darkTile ? 0.17 : noise * 0.045
        pixels.set(key, {
          x: gridX + column * pitch,
          y,
          distance,
          delay,
          symbol: FLOW_SYMBOLS[(column * 5 + row * 11) % FLOW_SYMBOLS.length],
          fillOpacity: 0.12 + 0.43 * nearLetter + fleck,
          symbolOpacity: 0.56 + 0.3 * nearLetter + (darkTile ? 0.13 : 0),
        })
      }
      const advance = () => {
        const progress = Math.min(1, distance / 7)
        const slowdown = progress * progress * (3 - 2 * progress)
        delay += Math.round(30 + 22 * slowdown)
        distance++
        place()
      }

      place()
      for (const [endColumn, endRow] of path.slice(1)) {
        const columnStep = Math.sign(endColumn - column)
        const rowStep = Math.sign(endRow - row)
        while (column !== endColumn) {
          column += columnStep
          advance()
        }
        while (row !== endRow) {
          row += rowStep
          advance()
        }
      }
    }
  }

  // Coordinates are columns and rows outward from the wordmark. Parallel runs
  // have an empty lane between them, except where they share a junction.
  const upper = bank(topY, -1)
  const leftUpper = columnAt(origins.topLeft)
  const centerUpper = columnAt(origins.topCenter)
  const rightUpper = columnAt(origins.topRight)

  upper([[leftUpper, 0], [leftUpper, 2], [12, 2], [12, 4], [7, 4], [7, 6]])
  upper([[12, 2], [8, 2], [8, 1], [5, 1]])
  upper([[12, 4], [12, 6], [15, 6], [15, 8], [16, 8]])
  upper([[7, 4], [4, 4], [4, 3], [2, 3]])
  upper([[leftUpper, 2], [leftUpper, 4], [20, 4], [20, 8], [19, 8], [19, 11]])
  upper([[12, 6], [11, 6], [11, 7], [9, 7]])

  upper([[centerUpper, 0], [centerUpper, 3], [23, 3], [23, 8], [24, 8], [24, 10]])
  upper([[centerUpper, 3], [27, 3], [27, 6], [25, 6]])

  upper([[rightUpper, 0], [rightUpper, 2], [31, 2], [31, 4], [35, 4], [35, 6], [38, 6]])
  upper([[31, 2], [35, 2], [35, 1], [41, 1]])
  upper([[35, 4], [39, 4], [39, 3], [43, 3]])
  upper([[31, 4], [31, 6], [30, 6], [30, 9], [29, 9]])
  upper([[31, 6], [33, 6], [33, 7], [34, 7]])

  const lower = bank(bottomY, 1)
  const leftLower = columnAt(origins.bottomCenter)
  const centerLower = columnAt(origins.bottomLeft)
  const rightLower = columnAt(origins.bottomRight)

  lower([[leftLower, 0], [leftLower, 2], [12, 2], [12, 4], [7, 4], [7, 6], [6, 6]])
  lower([[12, 2], [7, 2], [7, 1], [4, 1]])
  lower([[7, 4], [4, 4], [4, 3], [2, 3]])
  lower([[12, 4], [12, 7], [10, 7], [10, 8]])
  lower([[leftLower, 2], [leftLower, 4], [15, 4], [15, 7], [17, 7], [17, 10]])

  lower([[centerLower, 0], [centerLower, 3], [20, 3], [20, 9], [21, 9], [21, 11]])
  lower([[centerLower, 3], [22, 5], [24, 5], [24, 8], [25, 8]])

  lower([[rightLower, 0], [rightLower, 2], [30, 2], [30, 4], [35, 4], [35, 6], [38, 6]])
  lower([[30, 2], [35, 2], [35, 1], [41, 1]])
  lower([[30, 4], [27, 4], [27, 6], [29, 6], [29, 9]])
  lower([[35, 4], [39, 4], [39, 3], [43, 3]])
  lower([[35, 6], [33, 6], [33, 8]])

  return [...pixels.values()]
}
