import type { ChartConfig, NumericColorScale } from './types'

export interface NumericColorDomain {
  min: number
  max: number
  mode: NumericColorScale['mode']
  midpoint?: number
  transform(value: number): number
  inverse(value: number): number
  clamp(value: number): number
}

export const numericColorSettings = (config: ChartConfig) => config.colorEncoding?.mode === 'bins'
  ? config.colorEncoding.numericScale ?? config.colorEncoding.mapScale : undefined

export const colorScaleTransform = (mode: NumericColorScale['mode']) => mode === 'log' ? Math.log10
  : mode === 'symlog' ? (value: number) => Math.sign(value) * Math.log1p(Math.abs(value)) / Math.LN10 : (value: number) => value

export const colorScaleInverse = (mode: NumericColorScale['mode']) => mode === 'log' ? (value: number) => 10 ** value
  : mode === 'symlog' ? (value: number) => Math.sign(value) * Math.expm1(Math.abs(value) * Math.LN10) : (value: number) => value

export function numericColorDomain(scale: NumericColorScale, values: Iterable<number | null | undefined>, legacy?: { min: number; max: number; midpoint: number }): NumericColorDomain {
  const log = scale.mode === 'log'
  const valid = (value: number | null | undefined): value is number => value != null && Number.isFinite(value) && (!log || value > 0)
  let dataMin = Infinity, dataMax = -Infinity
  for (const value of values) if (valid(value)) { dataMin = Math.min(dataMin, value); dataMax = Math.max(dataMax, value) }
  const requestedMin = valid(scale.min) ? scale.min : undefined
  const requestedMax = valid(scale.max) ? scale.max : undefined
  let min = requestedMin ?? legacy?.min ?? (Number.isFinite(dataMin) ? dataMin : log ? 1 : 0)
  let max = requestedMax ?? legacy?.max ?? (Number.isFinite(dataMax) ? dataMax : log ? 10 : 1)
  if (max <= min) {
    if (requestedMin == null && requestedMax != null) min = log ? max / 10 : max - Math.max(1, Math.abs(max) * .1)
    else if (requestedMin != null && requestedMax != null && requestedMax < requestedMin) [min, max] = [max, min]
    else max = log ? min * 10 : min + Math.max(1, Math.abs(min) * .1)
  }
  if (!valid(max)) { max = min; min = log ? min / 10 : min - Math.max(1, Math.abs(min) * .1) }
  if (!valid(min)) { min = max; max = log ? max * 10 : max + Math.max(1, Math.abs(max) * .1) }
  const transform = colorScaleTransform(scale.mode)
  const inverse = colorScaleInverse(scale.mode)
  const clamp = (value: number) => Math.max(min, Math.min(max, value))
  return { min, max, mode: scale.mode, midpoint: legacy && clamp(legacy.midpoint), transform, inverse, clamp }
}
