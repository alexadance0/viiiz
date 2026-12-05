type Point = { x: number; y: number }
type Arrival = Point & { at: number; text: string }
const revealDuration = 280
const ease = 'cubic-bezier(.22,.61,.36,1)'

export function revealExampleMarks(
  chart: HTMLElement,
  kind: 'bar' | 'line' | 'butterfly',
  arrivals: Arrival[],
  colors: string[],
) {
  const animations: Animation[] = []
  const marks = colors.flatMap((color) => Array.from(chart.querySelectorAll<SVGGraphicsElement>(`svg :is(path,circle,rect)[fill="${color}"]`)))
  const byPosition = marks.map((mark) => ({ mark, bounds: mark.getBoundingClientRect() }))
  const animate = (element: Element, keyframes: Keyframe[], duration: number, delay: number, easing = ease) => {
    animations.push(element.animate(keyframes, { duration, delay, fill: 'both', easing }))
  }

  const bounds = chart.getBoundingClientRect()
  const midX = bounds.left + bounds.width / 2
  for (const arrival of arrivals) {
    let nearest = -1, distance = Infinity
    byPosition.forEach(({ bounds }, index) => {
      const x = kind === 'butterfly' ? bounds.right : bounds.left + bounds.width / 2
      const y = kind === 'bar' ? bounds.top : bounds.top + bounds.height / 2
      const offset = Math.hypot(x - arrival.x, y - arrival.y)
      if (offset < distance) { nearest = index; distance = offset }
    })
    if (nearest < 0) continue
    const [{ mark, bounds }] = byPosition.splice(nearest, 1)
    if (kind === 'line') {
      animate(mark, [{ opacity: 0 }, { opacity: 1 }], 140, arrival.at)
    } else {
      const clipped = kind === 'bar' ? 'inset(100% 0 0 0) fill-box'
        : bounds.left + bounds.width / 2 < midX ? 'inset(0 0 0 100%) fill-box' : 'inset(0 100% 0 0) fill-box'
      animate(mark, [{ opacity: 1, clipPath: clipped }, { opacity: 1, clipPath: 'inset(0 0 0 0) fill-box' }], revealDuration, arrival.at)
    }

    if (kind === 'bar') {
      const label = Array.from(chart.querySelectorAll('svg text[fill="#293968"]')).find((text) => text.textContent === `${arrival.text}%`)
      if (label) animate(label, [{ opacity: 0 }, { opacity: 1 }], 140, arrival.at + 175)
    }
  }

  if (kind === 'line' && arrivals.length > 1) {
    const paths = Array.from(chart.querySelectorAll<SVGPathElement>(`svg path[stroke="${colors[0]}"][fill="none"]`))
    const path = paths.sort((a, b) => b.getTotalLength() - a.getTotalLength())[0]
    const length = path?.getTotalLength()
    if (path && length) {
      const points = [...arrivals].sort((a, b) => a.x - b.x)
      const distances = [0]
      for (let i = 1; i < points.length; i++) distances.push(distances[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y))
      const delay = points[1].at
      const duration = points.at(-1)!.at - delay + 180
      const frames = points.slice(1).flatMap((point, index) => {
        const start = point.at - delay
        const finish = Math.min(duration, points[index + 2] ? points[index + 2].at - delay : duration)
        const frame = (time: number, distance: number): Keyframe => ({
          opacity: 1,
          offset: time / duration,
          strokeDasharray: `${length} ${length}`,
          strokeDashoffset: length * (1 - distance / (distances.at(-1) || 1)),
        })
        return [frame(start, distances[index]), frame(finish, distances[index + 1])]
      })
      animate(path, frames, duration, delay, 'linear')
    }
  }
  return animations
}
