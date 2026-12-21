import type { ChartConfig } from './types'

/** Endpoints and the largest departures from a straight segment retain the shape of a series. */
export function selectPointLabels(values: Array<number | null>, config: ChartConfig, name: string): Set<number> {
  const style = config.seriesStyles[name]
  const mode = style?.valueLabelMode ?? config.valueLabelMode ?? 'auto'
  const valid = values.flatMap((value, index) => value != null && Number.isFinite(value) ? [index] : [])
  if (style?.showValueLabels === false || mode === 'none' || !valid.length) return new Set()
  if (mode === 'all') return new Set(valid)
  const first = valid[0], last = valid.at(-1)!
  if (mode === 'ends') {
    if ((style?.valueLabelEnds ?? config.valueLabelEnds) === 'first') return new Set([first])
    if ((style?.valueLabelEnds ?? config.valueLabelEnds) === 'last') return new Set([last])
    return new Set([first, last])
  }
  const requested = style?.valueLabelCount ?? config.valueLabelCount ?? Math.floor((config.canvasWidth ?? 1000) / 150)
  const count = Math.min(valid.length, 50, Math.max(1, Math.round(requested)))
  const selected = new Set(count > 1 ? [first, last] : [])
  const anchors = new Set([first, last])
  while (selected.size < count) {
    const sorted = [...anchors].sort((a, b) => a - b)
    let best = -1, score = -1
    for (const index of valid) {
      if (selected.has(index)) continue
      const right = sorted.find((anchor) => anchor > index) ?? last
      const left = sorted.findLast((anchor) => anchor < index) ?? first
      const distance = Math.min(Math.abs(index - left), Math.abs(right - index))
      const expected = values[left]! + (values[right]! - values[left]!) * (index - left) / Math.max(1, right - left)
      const prominence = Math.abs(values[index]! - expected)
      const candidate = prominence * Math.sqrt(Math.max(1, distance)) + distance * 1e-8
      if (candidate > score) { score = candidate; best = index }
    }
    if (best < 0) break
    selected.add(best); anchors.add(best)
  }
  return selected
}

export const seriesMissingMode = (config: ChartConfig, name: string) => config.seriesStyles[name]?.missingMode ?? config.missingMode

export function interpolateLineGaps(values: Array<number | null>, positions: number[], step?: 'start' | 'end') {
  const result = [...values]
  const valid = values.flatMap((value, index) => value != null && Number.isFinite(value) ? [index] : [])
  for (let ordinal = 1; ordinal < valid.length; ordinal++) {
    const left = valid[ordinal - 1], right = valid[ordinal]
    for (let index = left + 1; index < right; index++) {
      const fraction = (positions[index] - positions[left]) / (positions[right] - positions[left] || right - left)
      result[index] = step === 'start' ? values[right] : step === 'end' ? values[left] : values[left]! + (values[right]! - values[left]!) * fraction
    }
  }
  return result
}
