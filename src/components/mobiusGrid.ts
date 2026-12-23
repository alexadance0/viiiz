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
  cellSize: 8,
  font: SYMBOL_GRID.font,
  palette: [[255, 89, 100]],
  contrast: 1.15,
  light: [-0.55, -0.75, 0.2],
  rotation: Math.PI / 16,
  flow: 0.7,
}

const tau = Math.PI * 2
const samples = 3
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const tilt = 0.52
const front = Math.sqrt(1 - tilt * tilt)
const roll = -0.23
const cr = Math.cos(roll), sr = Math.sin(roll)

// One half-turn across a full circuit. These projected points only sample
// the mask; neither triangles nor their edges are drawn to the canvas.
function project(u: number, v: number, phase: number, scale: number, width: number, height: number) {
  const twist = u / 2 + phase
  const r = 1 + v * Math.cos(twist)
  const x = r * Math.cos(u), y = r * Math.sin(u), z = v * Math.sin(twist)
  const down = tilt * y - front * z
  return {
    x: width / 2 + scale * (cr * x - sr * down),
    y: height / 2 + scale * (sr * x + cr * down),
    depth: front * y + tilt * z, u, v,
  }
}

type Point = ReturnType<typeof project>

function depthMap(width: number, height: number) {
  const depth = new Float32Array(width * height)
  const angle = new Float32Array(depth.length)
  const across = new Float32Array(depth.length)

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
        across[i] = a.v + s * (b.v - a.v) + t * (c.v - a.v)
      }
    }
  }

  function update(phase: number) {
    depth.fill(-Infinity)
    const scale = Math.min(width / 3.2, height / 2.2)
    const section = (u: number) => Array.from({ length: 5 }, (_, i) =>
      project(u, (i - 2) * 0.23, phase, scale, width, height))
    let previous = section(0)
    for (let i = 1; i <= 144; i++) {
      const next = section(tau * i / 144)
      for (let j = 0; j < 4; j++) {
        sample(previous[j], next[j], previous[j + 1])
        sample(previous[j + 1], next[j], next[j + 1])
      }
      previous = next
    }
  }
  return { depth, angle, across, update }
}

// Orient the analytic normal toward the viewer on both sides of the twist.
function shade(u: number, v: number, phase: number, depth: number, light: Triple) {
  const c = Math.cos(u / 2 + phase), s = Math.sin(u / 2 + phase)
  const radius = 1 + v * c
  const tangent = v / 2
  const nx = radius * s * Math.cos(u) - tangent * Math.sin(u)
  const ny = radius * s * Math.sin(u) + tangent * Math.cos(u)
  const nz = -radius * c
  const down = tilt * ny - front * nz, toward = front * ny + tilt * nz
  const dot = (cr * nx - sr * down) * light[0] + (sr * nx + cr * down) * light[1] + toward * light[2]
  const diffuse = Math.sign(toward) * dot / Math.hypot(radius, tangent)
  return 0.59 - diffuse * 0.41 - depth * 0.22 + (1 - radius) * 0.34 + 0.27 * (1 - Math.abs(toward) / Math.hypot(radius, tangent))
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
  const cell = Math.min(config.cellSize, width / 56)
  const cols = Math.floor(width / cell), rows = Math.floor(height / cell)
  const stride = cols * samples
  const map = depthMap(stride, rows * samples)
  const [lx, ly, lz] = config.light
  const length = Math.hypot(lx, ly, lz) || 1
  const light: Triple = [lx / length, ly / length, lz / length]
  const offsets = Array.from({ length: 5 }, (_, i) => {
    const step = (i + 1) * samples
    return [Math.round(step * light[0]), Math.round(step * light[1])]
  })
  function occlusionAt(index: number) {
    const x = index % stride
    let amount = 0
    for (const [dx, dy] of offsets) {
      if (x + dx < 0 || x + dx >= stride) continue
      const blocker = index + dy * stride + dx
      if (blocker < 0 || blocker >= map.depth.length) continue
      if (map.depth[blocker] > map.depth[index] + 0.32) amount += 0.06
    }
    return amount
  }
  ctx.font = config.font.replace(/[\d.]+px/, cell * 0.94 + 'px')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  return (time: number) => {
    const phase = -0.48 - time * config.rotation / 2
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
        if (nearest < 0) continue
        const u = map.angle[nearest], v = map.across[nearest]
        const wave = pulse(u, time) * config.flow
        const shadow = shade(u, v, phase, map.depth[nearest], light) + occlusionAt(nearest)
        const tone = clamp(0.5 + (shadow - 0.5) * config.contrast + wave * 0.24)
        const hue = config.palette.length === 1 ? 0 : 0.5 + 0.5 * Math.cos(u + 0.35) + wave * 0.16
        const coverage = hits / (samples * samples)
        const x = (width - cols * cell) / 2 + col * cell
        const y = (height - rows * cell) / 2 + row * cell
        ctx.globalAlpha = coverage * (0.055 + tone ** 1.35 * 0.94)
        ctx.fillStyle = colorAt(config.palette, hue, 1 - tone ** 3 * 0.32)
        ctx.fillRect(x, y, cell, cell)
        ctx.globalAlpha = coverage * (0.72 + tone * 0.28)
        ctx.fillStyle = tone > 0.66 ? '#fff' : colorAt(config.palette, hue, 0.86 - tone * 0.72)
        ctx.fillText(glyph(row * cols + col, tone, wave), x + cell / 2, y + cell * 0.54)
      }
    }
    ctx.globalAlpha = 1
  }
}
