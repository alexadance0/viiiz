import type { ChartConfig } from './types'
import { isNormalizedStackedChart } from './chartKinds'

type NumberFormatConfig = Pick<ChartConfig, 'kind' | 'marimekkoMode' | 'valueMode' | 'numberLocale' | 'numberDecimals' | 'numberOperation' | 'numberFactor' | 'numberGrouping' | 'numberZeroLabel' | 'numberPrefix' | 'numberSuffix' | 'yAxisAffixScope' | 'xAxisNumberPrefix' | 'xAxisNumberSuffix' | 'xAxisAffixScope' | 'valueLabelAffixesLinked' | 'valueLabelPrefix' | 'valueLabelSuffix' | 'xAxisStartLabel' | 'xAxisEndLabel'>
export type AxisTickPosition = 'first' | 'middle' | 'last'

export const axisAffixApplies = (scope: ChartConfig['yAxisAffixScope'], position?: AxisTickPosition) =>
  position == null || scope == null || scope === 'all' || scope === 'edges' && position !== 'middle' || scope === position

const numberFormats = new Map<string, Intl.NumberFormat>()

const formatNumber = (value: unknown, config: NumberFormatConfig, prefix: string, suffix: string): string => {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return String(value ?? '')
  if (numeric === 0 && config.numberZeroLabel != null && config.numberZeroLabel !== '') return config.numberZeroLabel
  const factor = Number.isFinite(config.numberFactor) && Number(config.numberFactor) !== 0 ? Math.abs(Number(config.numberFactor)) : 1
  const scaled = config.numberOperation === 'divide' ? numeric / factor : config.numberOperation === 'multiply' ? numeric * factor : numeric
  const decimals = config.numberDecimals
  const notation = decimals == null && scaled !== 0 && Math.abs(scaled) < 0.01 ? 'scientific' : 'standard'
  const useGrouping = config.numberGrouping ?? true
  const locale = config.numberLocale ?? 'ru-RU'
  const key = JSON.stringify([locale, decimals ?? null, notation, useGrouping])
  let formatter = numberFormats.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { notation, useGrouping, maximumFractionDigits: decimals ?? 2, minimumFractionDigits: decimals ?? 0 })
    if (numberFormats.size >= 32) numberFormats.delete(numberFormats.keys().next().value!)
    numberFormats.set(key, formatter)
  }
  const formatted = formatter.format(scaled)
  const percent = config.valueMode === 'percent' || (isNormalizedStackedChart(config.kind) && !(config.kind === 'marimekko' && config.marimekkoMode === 'absolute')) ? '%' : ''
  return `${prefix}${formatted}${percent}${suffix}`
}

export const formatYAxisNumber = (value: unknown, config: NumberFormatConfig, position?: AxisTickPosition) => {
  const show = axisAffixApplies(config.yAxisAffixScope, position)
  return formatNumber(value, config, show ? config.numberPrefix ?? '' : '', show ? config.numberSuffix ?? '' : '')
}

export const formatChartNumber = (value: unknown, config: NumberFormatConfig) =>
  config.valueLabelAffixesLinked === false
    ? formatNumber(value, config, config.valueLabelPrefix ?? '', config.valueLabelSuffix ?? '')
    : formatYAxisNumber(value, config)

export const formatXAxisNumber = (value: unknown, config: NumberFormatConfig, position?: AxisTickPosition) => {
  const show = axisAffixApplies(config.xAxisAffixScope, position)
  return formatNumber(value, {
    ...config,
    kind: isNormalizedStackedChart(config.kind) ? 'bar' : config.kind,
    valueMode: 'absolute',
    numberOperation: 'none',
    numberFactor: 1,
  }, show ? config.xAxisNumberPrefix ?? '' : '', show ? config.xAxisNumberSuffix ?? config.xAxisEndLabel ?? config.xAxisStartLabel ?? '' : '')
}
