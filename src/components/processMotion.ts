import { CENTERED_SYMBOLS, SYMBOL_GRID } from './symbolGrid'

const { cellWidth: step } = SYMBOL_GRID

export type StreamCell = {
  x: number
  y: number
  symbol: string
  color: string
  background: string
  source: boolean
  accent: string
  extend?: number
}

export type StreamPath = {
  cells: StreamCell[]
  distance: number[]
  length: number
  top: number
  bottom: number
}

// Walk backwards from the destination. Parallel lanes and incoming branches
// then meet at the same time, even where the stream turns horizontally.
export function streamPath(grid: Map<string, StreamCell>, last: number, top: number): StreamPath {
  const remaining = new Map<string, number>()
  const queue: [number, number][] = []
  function visit(x: number, y: number, distance: number) {
    const key = x + ':' + y
    if (!grid.has(key) || remaining.has(key)) return
    remaining.set(key, distance)
    queue.push([x, y])
  }
  for (const cell of grid.values()) {
    if (cell.y > top + last * step) visit(cell.x / step, last, 0)
  }
  for (const [x, y] of queue) {
    const next = remaining.get(x + ':' + y)! + 1
    visit(x - 1, y, next)
    visit(x + 1, y, next)
    visit(x, y - 1, next)
    visit(x, y + 1, next)
  }
  // On mobile the copy interrupts a vertical run. Include the hidden rows.
  const cells = [...grid.values()]
  const steps = [...grid].map(([key, cell]) => remaining.get(key) ?? last - Math.floor((cell.y - top) / step))
  const length = Math.max(1, ...steps)
  return { cells, distance: steps.map(n => length - n), length, top, bottom: top + (last + 1) * step }
}

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const peak = (x: number, radius: number) => Math.max(0, 1 - Math.abs(x) / radius) ** 2

export function animateStream(host: HTMLElement, paths: StreamPath[]) {
  const section = host.parentElement!
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const groups = host.querySelectorAll('g')
  let index = 0
  const tracks = paths.map(path => ({
    ...path,
    tiles: path.cells.map((cell, i) => {
      const group = groups[index++]
      const rect = group.querySelector('rect')!
      const text = group.querySelector('text')!
      const alternate = cell.symbol === '1' ? '0' : cell.symbol === '0' ? '1' : CENTERED_SYMBOLS[(i + 5) % CENTERED_SYMBOLS.length]
      text.textContent = cell.symbol
      let level = 0
      return {
        ...cell,
        distance: path.distance[i],
        paint(intensity: number) {
          const value = Math.round(clamp(intensity) * 20)
          if (value === level) return
          if ((value > 12) !== (level > 12)) text.textContent = value > 12 ? alternate : cell.symbol
          level = value
          rect.style.fill = value ? `color-mix(in srgb, ${cell.accent} ${value * 3.5}%, ${cell.background})` : ''
          text.style.fill = value ? `color-mix(in srgb, ${cell.color} ${100 - value * 5}%, #161622)` : ''
        },
      }
    }),
  }))
  let frame = 0, visible = false, lastScroll = -Infinity
  let pointer: { x: number; y: number } | undefined
  let hovered = -1
  const previews = [...section.querySelectorAll('.process-preview')]
  function draw(now: number) {
    frame = 0
    const box = host.getBoundingClientRect()
    const focus = innerHeight * 0.56 - box.top
    const scrollPower = clamp(1 - (now - lastScroll - 200) / 850)
    const x = (pointer?.x ?? 0) - box.left
    const y = (pointer?.y ?? 0) - box.top
    tracks.forEach((track, i) => {
      const span = track.bottom - track.top
      const head = (focus - track.top + 80) / (span + 160) * track.length
      for (const tile of track.tiles) {
        const proximity = pointer ? peak(Math.hypot(tile.x - x, tile.y - y), 105) : 0
        const scroll = peak(tile.distance - head, 8) * scrollPower
        const highlight = hovered === i ? peak(track.length - tile.distance, 9) * 0.62 : 0
        tile.paint(Math.max(scroll, proximity, highlight))
      }
    })
    if (scrollPower > 0) schedule()
  }
  function schedule() {
    if (visible && !motion.matches && !document.hidden && !frame) frame = requestAnimationFrame(draw)
  }
  function scroll() {
    lastScroll = performance.now()
    schedule()
  }
  function move(event: PointerEvent) {
    if (motion.matches || event.pointerType === 'touch') return
    pointer = { x: event.clientX, y: event.clientY }
    hovered = previews.findIndex(preview => preview.contains(event.target as Node))
    schedule()
  }
  function leave() {
    pointer = undefined
    hovered = -1
    schedule()
  }
  function reset() {
    cancelAnimationFrame(frame)
    frame = 0
    pointer = undefined
    hovered = -1
    lastScroll = -Infinity
    for (const track of tracks) for (const tile of track.tiles) tile.paint(0)
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) schedule()
    else reset()
  })
  observer.observe(host)
  window.addEventListener('scroll', scroll, { passive: true })
  section.addEventListener('pointermove', move)
  section.addEventListener('pointerleave', leave)
  motion.addEventListener('change', reset)
  document.addEventListener('visibilitychange', reset)
  return () => {
    observer.disconnect()
    window.removeEventListener('scroll', scroll)
    section.removeEventListener('pointermove', move)
    section.removeEventListener('pointerleave', leave)
    motion.removeEventListener('change', reset)
    document.removeEventListener('visibilitychange', reset)
    reset()
  }
}
