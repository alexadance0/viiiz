import type { ChartConfig } from './types'

function sameRecord(left: object | undefined, right: object | undefined) {
  if (left === right) return true
  if (!left || !right) return false
  const entries = Object.entries(left)
  return entries.length === Object.keys(right).length && entries.every(([key, value]) => Object.hasOwn(right, key) && Object.is(value, (right as Record<string, unknown>)[key]))
}

// Automatic point labels need to reserve the space occupied by annotations.
export const samePlotConfig = (left: ChartConfig, right: ChartConfig) => {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)])
  return [...keys].every((key) => {
    if (key === 'annotations' && (left.showValues || right.showValues)) return left.annotations === right.annotations || JSON.stringify(left.annotations) === JSON.stringify(right.annotations)
    if (key === 'lineInset') {
      const a = left.lineInset?.placement === 'right' ? left.lineInset : undefined
      const b = right.lineInset?.placement === 'right' ? right.lineInset : undefined
      return a?.xField === b?.xField && a?.from === b?.from && a?.to === b?.to && a?.rightWidthPercent === b?.rightWidthPercent
    }
    if (key === 'annotationLayout' || key === 'annotations' || key === 'decorations') return true
    if (key === 'minimumPlotInsets' || key === 'distributionFrequencyDomain' || key === 'waffleCellLayout') return sameRecord(left[key], right[key])
    return Object.is(left[key as keyof ChartConfig], right[key as keyof ChartConfig])
  })
}
