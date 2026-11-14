import { DUAL_AXIS_SETTING_KEYS, type ChartConfig, type DataTable } from '../../../core/types'
import { dualAxisSettings } from '../../chart-types/dual-axis/config'
import { compilePanel, type Multiples } from './multiples'

export const panelAppearanceGroups = {
  text: { label: 'Шрифты и оформление текста', keys: ['titleText', 'subtitleText', 'noteText', 'sourceText', 'axisTitleText', 'axisLabelText', 'xAxisTitleText', 'yAxisTitleText', 'xAxisLabelText', 'yAxisLabelText', 'legendText', 'valueText', 'directLabelText'] },
  colors: { label: 'Палитра и цвета рядов', keys: ['palette', 'paletteName', 'paletteBaseColor', 'paletteReversed', 'paletteGradientColors', 'paletteGradientSteps', 'color', 'barFillColor'] },
  grid: { label: 'Линии сетки и осей', keys: ['showHorizontalGrid', 'showVerticalGrid', 'gridColor', 'gridWidth', 'gridType', 'showZeroLine', 'zeroLineColor', 'zeroLineWidth', 'zeroLineType', 'axisLineColor', 'axisLineWidth', 'axisLineType', 'showXAxisLine', 'showYAxisLine', 'showXTicks', 'showYTicks', 'tickLength'] },
  numbers: { label: 'Формат чисел и аффиксы', keys: ['numberLocale', 'numberDecimals', 'numberOperation', 'numberFactor', 'numberGrouping', 'numberZeroLabel', 'numberPrefix', 'numberSuffix', 'yAxisAffixScope', 'xAxisNumberPrefix', 'xAxisNumberSuffix', 'xAxisAffixScope', 'valueLabelAffixesLinked', 'valueLabelPrefix', 'valueLabelSuffix'] },
} satisfies Record<string, { label: string; keys: (keyof ChartConfig)[] }>

export type PanelAppearanceGroup = keyof typeof panelAppearanceGroups

function seriesColors(table: DataTable, config: ChartConfig) {
  const plot = compilePanel(table, config)?.plot
  if (!plot) return []
  const series = plot.kind === 'dual-axis' ? plot.layers.flatMap(({ plot }) => [...plot.series])
    : 'series' in plot ? plot.series : 'slices' in plot ? plot.slices : []
  return series.flatMap((item) => 'name' in item && 'color' in item && typeof item.color === 'string' ? [{ name: item.name, color: item.color }] : [])
}

export function copyMultiplesAppearance(table: DataTable, grid: Multiples, sourceId: string, targets: string[], groups: PanelAppearanceGroup[]): Multiples {
  const source = grid.panels.find((panel) => panel?.id === sourceId)?.config
  if (!source || !targets.length || !groups.length) return grid
  const keys = groups.flatMap<keyof ChartConfig>((group) => panelAppearanceGroups[group].keys)
  const appearance = Object.fromEntries(keys.map((key) => [key, source[key]]))
  const axisKeys = DUAL_AXIS_SETTING_KEYS.filter((key) => keys.includes(key))
  const sourceAxes = source.kind === 'dual-axis' ? dualAxisSettings(source) : null
  const sourceColors = groups.includes('colors') ? seriesColors(table, source) : []
  return { ...grid, panels: grid.panels.map((panel) => {
    if (!panel || panel.id === sourceId || !targets.includes(panel.id)) return panel
    const config = { ...panel.config, ...structuredClone(appearance) }
    if (groups.includes('text') && source.customFonts?.length) {
      const fonts = [...(config.customFonts ?? []), ...source.customFonts]
      config.customFonts = [...new Map(fonts.map((font) => [JSON.stringify([font.name, font.weight ?? 400, font.style ?? 'normal']), font])).values()]
    }
    if (config.kind === 'dual-axis' && axisKeys.length) {
      const axes = dualAxisSettings(config)
      const copyAxis = (side: 'left' | 'right') => ({
        ...axes[side],
        axis: { ...axes[side].axis, ...structuredClone(Object.fromEntries(axisKeys.map((key) => [key, sourceAxes?.[side].axis?.[key] ?? source[key]]))) },
      })
      config.dualAxis = { ...axes, left: copyAxis('left'), right: copyAxis('right') }
    }
    if (sourceColors.length) {
      config.seriesStyles = { ...config.seriesStyles }
      const items = seriesColors(table, panel.config)
      for (const [index, item] of items.entries()) {
        const sourceItem = sourceColors.find((candidate) => candidate.name === item.name) ?? sourceColors[index]
        if (sourceItem) config.seriesStyles[item.name] = { ...config.seriesStyles[item.name], color: sourceItem.color }
      }
    }
    return { ...panel, config }
  }) }
}
