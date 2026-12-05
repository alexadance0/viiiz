import { isAreaChart, isLineLikeChart } from './chartKinds'
import { mixHexColors, visibleFillColor } from './color'
import { seriesColorOverride, seriesPalette } from './seriesColor'
import type { ChartConfig, ChartKind } from './types'

export const supportsLineColorDistribution = (kind: ChartKind) => isLineLikeChart(kind) && !isAreaChart(kind)

export const activeLineColorDistribution = (config: ChartConfig) =>
  supportsLineColorDistribution(config.kind) ? config.lineColorDistribution : undefined

export function lineChangeColors(config: ChartConfig) {
  const palette = seriesPalette(config)
  const neutral = config.paletteName === 'diverging' && config.paletteGradientColors?.length === 3
    ? config.paletteGradientColors[1] : config.axisLabelText.color
  return { decrease: palette[0], neutral, increase: palette.at(-1)! }
}

export function distributedLineColor(config: ChartConfig, name: string, colors?: ReadonlyMap<string, string>) {
  const color = colors?.get(name)
  if (color == null) return undefined
  return config.seriesStyles[name]?.linkedPaletteColor ? color : seriesColorOverride(config, name) ?? color
}

export function distributeLineColors(
  config: ChartConfig,
  series: ReadonlyArray<{ name: string; data: readonly (number | null)[] }>,
  visible: (index: number) => boolean = () => true,
) {
  const mode = activeLineColorDistribution(config)
  if (!mode) return undefined

  const metrics = new Map<string, number>()
  for (const { name, data } of series) {
    const available = (value: number | null, index: number): value is number =>
      value != null && Number.isFinite(value) && visible(index) && (config.yAxisScaleType !== 'log' || value > 0)
    const first = data.findIndex(available)
    const last = data.findLastIndex(available)
    if (first < 0) continue
    const value = mode === 'first' ? data[first]! : mode === 'last' ? data[last]!
      : last === first ? NaN : data[last]! - data[first]!
    if (Number.isFinite(value)) metrics.set(name, value)
  }

  if (mode === 'first' || mode === 'last') {
    const palette = seriesPalette(config)
    const distinct = [...new Set(metrics.values())].sort((a, b) => a - b)
    const slots = new Map(distinct.map((value, index) => [
      value, palette[Math.round(index * (palette.length - 1) / Math.max(1, distinct.length - 1))],
    ]))
    return new Map([...metrics].map(([name, value]) => [name, slots.get(value)!]))
  }

  const { decrease, neutral, increase } = lineChangeColors(config)
  const maximum = [...metrics.values()].reduce((max, value) => Math.max(max, Math.abs(value)), 0)
  return new Map([...metrics].map(([name, value]) => {
    if (value === 0) return [name, neutral]
    const endpoint = value < 0 ? decrease : increase
    if (mode === 'direction' || Math.abs(value) === maximum) return [name, endpoint]
    const background = config.canvasBackground ?? '#ffffff'
    return [name, mixHexColors(visibleFillColor(neutral, 1, background), visibleFillColor(endpoint, 1, background), Math.abs(value) / maximum)]
  }))
}
