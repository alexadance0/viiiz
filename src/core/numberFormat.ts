import type { ChartConfig } from './types'
import { isNormalizedStackedChart } from './chartKinds'

type NumberFormatConfig = Pick<ChartConfig, 'kind' | 'marimekkoMode' | 'valueMode' | 'numberLocale' | 'numberDecimals' | 'numberOperation' | 'numberFactor' | 'numberGrouping' | 'numberZeroLabel' | 'numberPrefix' | 'numberSuffix' | 'yAxisAffixScope' | 'xAxisNumberPrefix' | 'xAxisNumberSuffix' | 'xAxisAffixScope' | 'valueLabelAffixesLinked' | 'valueLabelPrefix' | 'valueLabelSuffix' | 'xAxisStartLabel' | 'xAxisEndLabel'>
export type AxisTickPosition = 'first' | 'middle' | 'last'
const calendarDayFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })

export const axisAffixApplies = (scope: ChartConfig['yAxisAffixScope'], position?: AxisTickPosition) =>
  position == null || scope == null || scope === 'all' || scope === 'edges' && position !== 'middle' || scope === position

const numberFormats = new Map<string, Intl.NumberFormat>()

const numberScaleFactor = (config: Pick<NumberFormatConfig, 'numberFactor'>) =>
  Number.isFinite(config.numberFactor) && Number(config.numberFactor) !== 0 ? Math.abs(Number(config.numberFactor)) : 1

export const numberDisplayMultiplier = (config: Pick<NumberFormatConfig, 'numberFactor' | 'numberOperation'>) => {
  const factor = numberScaleFactor(config)
  return config.numberOperation === 'divide' ? 1 / factor : config.numberOperation === 'multiply' ? factor : 1
}

const formatNumber = (value: unknown, config: NumberFormatConfig, prefix: string, suffix: string): string => {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return String(value ?? '')
  if (numeric === 0 && config.numberZeroLabel != null && config.numberZeroLabel !== '') return config.numberZeroLabel
  const factor = numberScaleFactor(config)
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

type ValueFormatConfig = NumberFormatConfig & Pick<ChartConfig, 'movingAverageDayOfYear'>

export const usesMovingAverageDayOfYear = (config: Pick<ValueFormatConfig, 'kind' | 'movingAverageDayOfYear'>) =>
  config.movingAverageDayOfYear === true && (config.kind === 'moving-average-line' || config.kind === 'moving-average-scatter')

export const formatYAxisNumber = (value: unknown, config: ValueFormatConfig, position?: AxisTickPosition) => {
  if (usesMovingAverageDayOfYear(config) && typeof value === 'number' && value >= 1 && value <= 365) {
    return calendarDayFormat.format(new Date(Date.UTC(2001, 0, Math.round(value))))
  }
  const show = axisAffixApplies(config.yAxisAffixScope, position)
  return formatNumber(value, config, show ? config.numberPrefix ?? '' : '', show ? config.numberSuffix ?? '' : '')
}

export const formatChartNumber = (value: unknown, config: ValueFormatConfig) =>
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

// Older projects sometimes stored the value unit on screen X instead of the measure.
export const legacyHorizontalAffixes = (config: NumberFormatConfig) =>
  !config.numberPrefix && !config.numberSuffix && !!(config.xAxisNumberPrefix || config.xAxisNumberSuffix || config.xAxisStartLabel || config.xAxisEndLabel)

export const formatHorizontalValue = (value: unknown, config: NumberFormatConfig, position?: AxisTickPosition) =>
  legacyHorizontalAffixes(config) ? formatXAxisNumber(value, config, position) : formatYAxisNumber(value, config, position)
