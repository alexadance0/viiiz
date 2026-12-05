import { dualAxisSettings } from '../features/chart-types/dual-axis/config'
import { isBarChart } from './chartKinds'
import type { ChartConfig, ChartSeriesStyle } from './types'

const FALLBACK_PALETTE = ['#1923e3', '#168a72', '#e56b45', '#d0a52b', '#3f8fba', '#a45ca4', '#6f9d45', '#c64f70']

export const seriesPalette = (config: ChartConfig) =>
  config.palette?.length ? config.palette : [config.color, ...FALLBACK_PALETTE.slice(1)]

export function seriesColorOverride(config: ChartConfig, name: string) {
  const style = config.seriesStyles[name]
  return style?.color ?? (style?.paletteColorIndex == null ? undefined : seriesPalette(config)[style.paletteColorIndex])
}

export function seriesColorSource(style?: ChartSeriesStyle) {
  return style?.color != null && !style.linkedPaletteColor ? 'custom' : style?.paletteColorIndex != null ? 'palette' : 'automatic'
}

export function getSeriesColor(config: ChartConfig, name: string, index: number) {
  const palette = seriesPalette(config)
  return seriesColorOverride(config, name)
    ?? (config.kind === 'seasonal-line' ? config.seasonalAccentYears?.includes(name) ? config.color : config.seasonalMutedColor ?? '#d9d7df' : undefined)
    ?? (isBarChart(config.kind) || config.kind === 'dual-axis' && dualAxisSettings(config)[config.seriesStyles[name]?.dualAxisSide ?? (index === 0 ? 'left' : 'right')].type === 'bar' ? config.barFillColor : undefined)
    ?? palette[(config.seriesStyles[name]?.automaticColorIndex ?? index) % palette.length]
}
