import { segmentIntersectsRect, type Rect } from './geometry'

type Leader = { points: number[][]; axis: 0 | 1 }
type Label = { bounds: Rect; leaders: Leader[]; pinned: boolean }
type Segment = [number[], number[]]
type Route = { start: number[]; segments: Segment[] }

const epsilon = 1e-6
const samePoint = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) < epsilon && Math.abs(a[1] - b[1]) < epsilon
const segments = (points: number[][]): Segment[] => points.slice(1).flatMap((end, i) => samePoint(points[i], end) ? [] : [[points[i], end]])
const cross = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

function intersects([a, b]: Segment, [c, d]: Segment, sharedStart?: number[]) {
  for (const axis of [0, 1]) {
    if (Math.max(a[axis], b[axis]) < Math.min(c[axis], d[axis]) - epsilon || Math.max(c[axis], d[axis]) < Math.min(a[axis], b[axis]) - epsilon) return false
  }
  const sides = [cross(a, b, c), cross(a, b, d), cross(c, d, a), cross(c, d, b)]
  const meetAtAnchor = sharedStart && [a, b].some((point) => samePoint(point, sharedStart)) && [c, d].some((point) => samePoint(point, sharedStart))
  if (sides.every((value) => Math.abs(value) < epsilon)) {
    const axis = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? 0 : 1
    const overlap = Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis])) - Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis]))
    return overlap > epsilon || !meetAtAnchor
  }
  const side = (value: number) => Math.abs(value) < epsilon ? 0 : Math.sign(value)
  return !meetAtAnchor && side(sides[0]) * side(sides[1]) <= 0 && side(sides[2]) * side(sides[3]) <= 0
}

const hitsLabel = ([a, b]: Segment, rect: Rect, padding: number) => segmentIntersectsRect(
  { x: rect.x - padding, y: rect.y - padding, width: rect.width + 2 * padding, height: rect.height + 2 * padding },
  { x: a[0], y: a[1] }, { x: b[0], y: b[1] },
)
const toRoute = (points: number[][]): Route => ({ start: points[0], segments: segments(points) })
const routesIntersect = (a: Route, b: Route) => {
  const shared = samePoint(a.start, b.start) ? a.start : undefined
  return a.segments.some((part) => b.segments.some((segment) => intersects(part, segment, shared)))
}

function elbow(leader: Leader, first: number, last: number) {
  const { points, axis } = leader
  const start = points[0], end = points.at(-1)!
  const from = [...start], to = [...end]
  from[axis] = first
  to[axis] = last
  return [start, from, to, end].filter((point, i, route) => !i || !samePoint(point, route[i - 1]))
}

/** Try the existing shape, a common bend, and bends earlier or later in the gap. */
export function routeDirectLeaders<T extends Label>(labels: T[], lineWidth = 1) {
  const active = new Set(labels)
  const automatic = labels.filter(({ pinned }) => !pinned)
  const occupied = labels.filter(({ pinned }) => pinned).flatMap(({ leaders }) => leaders.map(({ points }) => toRoute(points)))
  const leaders = automatic.flatMap((label) => label.leaders)
  const initial = leaders.map(({ points }) => toRoute(points))
  const conflicting = new Set<Leader>()
  initial.forEach((route, index) => {
    for (let other = index + 1; other < initial.length; other++) {
      if (routesIntersect(route, initial[other])) { conflicting.add(leaders[index]); conflicting.add(leaders[other]) }
    }
  })
  const corridors = new Map<string, { start: number; end: number }>()
  const directionKey = ({ points, axis }: Leader) => `${axis}:${Math.sign(points.at(-1)![axis] - points[0][axis])}`
  for (const { leaders } of automatic) for (const leader of leaders) {
    const { points, axis } = leader
    const start = points[0][axis], end = points.at(-1)![axis], key = directionKey(leader)
    const sign = Math.sign(end - start)
    const corridor = corridors.get(key) ?? { start: -Infinity, end: Infinity }
    corridors.set(key, { start: Math.max(corridor.start, sign * start), end: Math.min(corridor.end, sign * end) })
  }
  const routes = new Map<T, number[][][]>()
  for (const label of automatic) {
    const used: typeof occupied = []
    const shapes: number[][][] = []
    const obstacles = [...active].filter((other) => other !== label)
    for (const leader of label.leaders) {
      const { points, axis } = leader
      const start = points[0], end = points.at(-1)!, delta = end[axis] - start[axis], sign = Math.sign(delta)
      const corridor = corridors.get(directionKey(leader))!
      const bend = Math.min(6, (corridor.end - corridor.start) / 3)
      const candidates = [points]
      if (bend > 0) {
        const common = elbow(leader, sign * (corridor.start + bend), sign * (corridor.end - bend))
        if (conflicting.has(leader)) candidates.unshift(common)
        else candidates.push(common)
      }
      if (Math.abs(delta) >= 1) for (const fraction of [0, .25, .5, .75, 1]) {
        const at = start[axis] + delta * fraction
        const half = Math.min(Math.abs(delta) * .12, 6)
        const low = Math.max(Math.min(start[axis], end[axis]), at - half), high = Math.min(Math.max(start[axis], end[axis]), at + half)
        candidates.push(elbow(leader, sign > 0 ? low : high, sign > 0 ? high : low))
      }
      const previous = [...occupied, ...used]
      const route = candidates.find((candidate) => {
        const shape = toRoute(candidate)
        return shape.segments.every((part) => obstacles.every(({ bounds }) => !hitsLabel(part, bounds, lineWidth / 2 + 1)))
          && previous.every((other) => !routesIntersect(shape, other))
      })
      if (!route) break
      shapes.push(route)
      used.push(toRoute(route))
    }
    if (shapes.length === label.leaders.length) { routes.set(label, shapes); occupied.push(...used) }
    else active.delete(label)
  }
  return routes
}
