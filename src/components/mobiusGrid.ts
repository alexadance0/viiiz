import { FLOW_SYMBOLS, SYMBOL_GRID } from './symbolGrid'

type Triple = readonly [number, number, number]
export interface RibbonSettings {
  cellSize: number
  font: string
  palette: readonly [Triple] | readonly [Triple, Triple] | readonly [Triple, Triple, Triple]
  contrast: number
  light: Triple
  rotation: number // radians per second
  flow: number
}

export const ribbonSettings: RibbonSettings = {
  cellSize: 7,
  font: SYMBOL_GRID.font,
  palette: [[255, 89, 100]],
  contrast: 1.15,
  light: [-0.55, -0.75, 0.2],
  rotation: Math.PI / 21,
  flow: 0.7,
}

const tau = Math.PI * 2
const samples = 3
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const mix = (a: number, b: number, k: number) => a + (b - a) * k

// A lifted figure eight: the two passes through the center are separated in depth.
function center(u: number, phase: number) {
  const x = 1.68 * Math.sin(u)
  const y = 0.69 * Math.sin(2 * u)
  const z = 0.63 * Math.cos(u)
  const roll = -0.19 + 0.13 * Math.sin(phase)
  const pitch = 0.16 * Math.cos(phase)
  const down = y * Math.cos(pitch) - z * Math.sin(pitch)
  return {
    x: x * Math.cos(roll) - down * Math.sin(roll),
    y: x * Math.sin(roll) + down * Math.cos(roll),
    depth: y * Math.sin(pitch) + z * Math.cos(pitch),
  }
}

function depthMap(width: number, height: number, light: Triple) {
  const depth = new Float32Array(width * height)
  const angle = new Float32Array(depth.length)
  const shading = new Float32Array(depth.length)

  type Point = { x: number; y: number; depth: number; u: number; shade: number }

  function sample(a: Point, b: Point, c: Point) {
    const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y
    const det = bx * cy - by * cx
    if (Math.abs(det) < 1e-6) return
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)))
    const right = Math.min(width, Math.ceil(Math.max(a.x, b.x, c.x)))
    const top = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)))
    const bottom = Math.min(height, Math.ceil(Math.max(a.y, b.y, c.y)))
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const dx = x + 0.5 - a.x, dy = y + 0.5 - a.y
        const s = (dx * cy - dy * cx) / det
        const t = (dy * bx - dx * by) / det
        if (s < 0 || t < 0 || s + t > 1) continue
        const i = y * width + x
        const z = a.depth + s * (b.depth - a.depth) + t * (c.depth - a.depth)
        if (z <= depth[i]) continue
        depth[i] = z
        angle[i] = a.u + s * (b.u - a.u) + t * (c.u - a.u)
        shading[i] = a.shade + s * (b.shade - a.shade) + t * (c.shade - a.shade)
      }
    }
  }

  function update(phase: number) {
    depth.fill(-Infinity)
    const segments = 192
    const path = Array.from({ length: segments }, (_, i) => center(tau * i / segments, phase))
    const xs = path.map(p => p.x), ys = path.map(p => p.y)
    const midX = (Math.min(...xs) + Math.max(...xs)) / 2
    const midY = (Math.min(...ys) + Math.max(...ys)) / 2
    const scale = Math.min(width / 4.75, height / 3.2)

    // Rotate the transverse axis through half a turn so opposite edges
    // meet at the seam. The projected triangles are never drawn.
    function section(i: number) {
      const u = tau * i / segments
      const p = path[i % segments]
      const prev = path[(i + segments - 1) % segments], next = path[(i + 1) % segments]
      const dx = next.x - prev.x, dy = next.y - prev.y
      const len = Math.hypot(dx, dy)
      const nx = -dy / len, ny = dx / len
      const dz = next.depth - prev.depth
      const length = Math.hypot(len, dz)
      const twist = u / 2 + 0.66 * Math.cos(u) + 0.64 * Math.sin(u) * Math.cos(u - phase)
        + 0.16 * Math.sin(phase)
      const c = Math.cos(twist), s = Math.sin(twist)
      const bx = -dx / len * dz / length, by = -dy / len * dz / length, bz = len / length
      const normal = (c * bx - s * nx) * light[0] + (c * by - s * ny) * light[1] + c * bz * light[2]
      return Array.from({ length: 5 }, (_, j) => {
        const side = (j - 2) / 2
        const v = 0.405 * side
        return {
          x: width / 2 + scale * (p.x - midX + v * (c * nx + s * bx)),
          y: height / 2 + scale * (p.y - midY + v * (c * ny + s * by)),
          depth: p.depth + v * s * bz,
          u,
          shade: 0.54 - 0.23 * normal * Math.sign(c) + 0.26 * side * s - 0.31 * p.depth,
        }
      })
    }
    let previous = section(0)
    for (let i = 1; i <= segments; i++) {
      const next = section(i)
      for (let j = 0; j < next.length - 1; j++) {
        sample(previous[j], next[j], previous[j + 1])
        sample(previous[j + 1], next[j], next[j + 1])
      }
      previous = next
    }
  }
  return { depth, angle, shading, update }
}

function pulse(u: number, time: number) {
  return ((1 + Math.cos(3 * u - time * 1.6)) / 2) ** 9
}

function colorAt(palette: RibbonSettings['palette'], position: number, strength: number) {
  const k = clamp(position) * (palette.length - 1)
  const i = Math.floor(k)
  const end = palette[i + 1] ?? palette[i]
  const channel = (index: number) => Math.round(mix(palette[i][index], end[index], k - i) * strength)
  return 'rgb(' + channel(0) + ',' + channel(1) + ',' + channel(2) + ')'
}

const alphabets = ['.1-+', FLOW_SYMBOLS, '002349#$']
function glyph(index: number, shade: number, wave: number) {
  const hash = Math.imul(index + 1, 2654435761)
  const seed = (hash ^ (hash >>> 16)) >>> 0
  const density = shade + (seed % 17) / 80
  const chars = alphabets[density < 0.36 ? 0 : density < 0.8 ? 1 : 2]
  return chars[(seed + (wave > 0.48 ? 1 : 0)) % chars.length]
}

export function createRibbon(ctx: CanvasRenderingContext2D, width: number, height: number, config = ribbonSettings) {
  const cell = Math.min(config.cellSize, width / 66)
  const cols = Math.floor(width / cell), rows = Math.floor(height / cell)
  const stride = cols * samples
  const [lx, ly, lz] = config.light
  const length = Math.hypot(lx, ly, lz) || 1
  const light: Triple = [lx / length, ly / length, lz / length]
  const map = depthMap(stride, rows * samples, light)
  // Check all sides of the upper strand, including its unlit edge.
  // Samples on the same strand are excluded by their path parameter.
  const offsets = Array.from({ length: 8 }, (_, i) => {
    const x = Math.cos(i * tau / 8), y = Math.sin(i * tau / 8)
    return { x, y, weight: 0.92 + 0.08 * (x * light[0] + y * light[1]) }
  })
  function occlusionAt(index: number) {
    const col = index % stride
    for (let distance = 1; distance <= 5; distance++) {
      for (const { x, y, weight } of offsets) {
        const dx = Math.round(distance * samples * x)
        if (col + dx < 0 || col + dx >= stride) continue
        const blocker = index + Math.round(distance * samples * y) * stride + dx
        if (blocker < 0 || blocker >= map.depth.length) continue
        if (map.depth[blocker] < map.depth[index] + 0.52) continue
        const gap = Math.abs(map.angle[blocker] - map.angle[index])
        if (Math.min(gap, tau - gap) > 1) return weight * 0.82 * (1 - distance / 6) ** 1.3
      }
    }
    return 0
  }
  const neighbors = [-stride, stride, -1, 1].map(offset => offset * samples)
  ctx.font = config.font.replace(/[\d.]+px/, cell * 0.94 + 'px')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  return (time: number) => {
    const phase = -0.38 + time * config.rotation
    map.update(phase)
    ctx.clearRect(0, 0, width, height)
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        let hits = 0, nearest = -1
        const start = samples * (row * stride + col)
        for (let j = 0; j < samples; j++) {
          for (let k = 0; k < samples; k++) {
            const i = start + j * stride + k
            if (map.depth[i] === -Infinity) continue
            hits++
            if (nearest < 0 || map.depth[i] > map.depth[nearest]) nearest = i
          }
        }
        // Keep a fringe of bare symbols outside the painted silhouette.
        const index = row * cols + col
        const hash = Math.imul(index + 11, 0x9e3779b1)
        const random = (Math.imul(hash ^ (hash >>> 16), 0x85ebca6b) >>> 0) / 4294967296
        const coverage = hits / (samples * samples)
        let edge = coverage < 1
        const center = start + stride + 1
        for (const offset of neighbors) {
          const neighbor = center + offset
          if (!Number.isFinite(map.depth[neighbor])) edge = true
          else if (nearest < 0 && random < 0.76) nearest = neighbor
        }
        if (nearest < 0 && random < 0.3) {
          for (const offset of neighbors) {
            if (Math.abs(offset) === samples && (col < 2 || col >= cols - 2)) continue
            const neighbor = center + 2 * offset
            if (Number.isFinite(map.depth[neighbor])) {
              nearest = neighbor
              break
            }
          }
        }
        if (nearest < 0) continue
        const u = map.angle[nearest]
        const wave = pulse(u, time) * config.flow
        const shadow = map.shading[nearest] + occlusionAt(nearest)
        const tone = clamp(0.5 + (shadow - 0.5) * config.contrast + wave * 0.18)
        const hue = config.palette.length === 1 ? 0 : 0.5 + 0.5 * Math.cos(u + 0.35) + wave * 0.16
        const x = (width - cols * cell) / 2 + col * cell
        const y = (height - rows * cell) / 2 + row * cell
        const bare = edge || random < 0.035
        if (!bare) {
          ctx.globalAlpha = 0.055 + tone ** 1.35 * 0.94
          ctx.fillStyle = colorAt(config.palette, hue, 1 - tone ** 3 * 0.46)
          ctx.fillRect(x, y, cell, cell)
        }
        ctx.globalAlpha = bare ? 0.42 + coverage * 0.54 : 0.72 + tone * 0.28
        ctx.fillStyle = bare ? colorAt(config.palette, hue, 0.94 - tone * 0.22)
          : tone > 0.66 ? '#fff' : colorAt(config.palette, hue, 0.86 - tone * 0.72)
        ctx.fillText(glyph(index, tone, wave), x + cell / 2, y + cell * 0.54)
      }
    }
    ctx.globalAlpha = 1
  }
}
