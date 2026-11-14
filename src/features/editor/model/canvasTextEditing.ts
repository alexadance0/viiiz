import type { ChartConfig, ChartTextStyle } from '../../../core/types'
import { isDistributionChart, usesHorizontalAxes } from '../../../core/chartKinds'
import { dualAxisLayerConfig, updateDualAxisOverrides } from '../../chart-types/dual-axis/config'

export type CanvasTextSection = 'x-axis-title' | 'y-axis-title' | 'right-y-axis-title' | 'x-axis-labels' | 'y-axis-labels' | 'right-y-axis-labels' | 'legend'
export interface CanvasTextTarget {
  guide?: 'color-scale' | 'size-scale'
  section: CanvasTextSection
  x: number
  y: number
  category?: { axis: 'x' | 'y'; key: string; text: string; editable?: boolean }
  legend?: { name: string; itemId?: string; text: string; direct?: boolean }
  tick?: { key: string; text: string }
  graphic?: { id: string; text: string }
  bounds?: { x: number; y: number; width: number; height: number }
}
export const canvasTextCanEdit = (target: CanvasTextTarget) => target.category ? target.category.editable !== false
  : target.tick ? false : target.guide === 'color-scale' ? false
  : target.graphic ? !/^(size-scale-value:|slope-scale:|heatmap-scale-)/.test(target.graphic.id)
  : Boolean(target.legend || target.section.endsWith('title') || target.guide === 'size-scale')
export const canvasTextKey = (target: CanvasTextTarget) => target.graphic ? JSON.stringify([target.section, 'graphic', target.graphic.id])
  : target.category ? JSON.stringify([target.section, 'category', target.category.key])
  : target.tick ? JSON.stringify([target.section, 'tick', target.tick.key])
  : target.legend ? JSON.stringify(['legend', 'item', target.legend.itemId ?? target.legend.name]) : undefined
export const isCanvasTextSection = (section: string): section is CanvasTextSection => section === 'legend' || /^(x|y|right-y)-axis-(title|labels)$/.test(section)

export const swapsCanvasAxes = (config: ChartConfig) => usesHorizontalAxes(config) && !isDistributionChart(config.kind)

export function canvasAxisConfig(config: ChartConfig, section: CanvasTextSection) {
  const side = section.startsWith('right-y') ? 'right' : section.startsWith('y-axis') ? 'left' : undefined
  const current = config.kind === 'dual-axis' && side ? dualAxisLayerConfig(config, side) : config
  return { config: current, update: (next: ChartConfig) => config.kind === 'dual-axis' && side ? updateDualAxisOverrides(config, side, next) : next }
}

export function canvasTextStyle(config: ChartConfig, target: CanvasTextTarget, scope: 'item' | 'group' = 'item'): { style: ChartTextStyle; update(style: ChartTextStyle): ChartConfig } {
  const base = canvasTextGroupStyle(config, target)
  const key = canvasTextKey(target)
  if (scope === 'group' || !key || target.legend?.direct) return base
  return {
    style: { ...base.style, ...config.canvasTextOverrides?.[key]?.style },
    update: (style) => {
      const changes = Object.fromEntries((Object.keys(style) as Array<keyof ChartTextStyle>).filter((field) => style[field] !== base.style[field]).map((field) => [field, style[field]]))
      return { ...config, canvasTextOverrides: { ...config.canvasTextOverrides, [key]: { ...config.canvasTextOverrides?.[key], style: changes } } }
    },
  }
}

function canvasTextGroupStyle(config: ChartConfig, target: CanvasTextTarget): { style: ChartTextStyle; update(style: ChartTextStyle): ChartConfig } {
  if (target.section === 'legend') {
    const direct = target.legend ? target.legend.direct === true : config.showDirectLabels
    const name = target.legend?.name
    const style = direct ? name && config.seriesStyles[name]?.directLabelText || config.directLabelText || config.legendText : config.legendText
    return { style, update: (next) => direct && name
      ? { ...config, seriesStyles: { ...config.seriesStyles, [name]: { ...config.seriesStyles[name], directLabelText: next } } }
      : { ...config, [direct ? 'directLabelText' : 'legendText']: next } }
  }
  const axis = canvasAxisConfig(config, target.section)
  let x = target.section.startsWith('x-')
  const title = target.section.endsWith('title')
  // Titles already carry logical sections; tick events carry physical axes.
  if (!title && swapsCanvasAxes(config)) x = !x
  const key = title ? x ? 'xAxisTitleText' : 'yAxisTitleText' : x ? 'xAxisLabelText' : 'yAxisLabelText'
  return { style: axis.config[key] ?? axis.config[title ? 'axisTitleText' : 'axisLabelText'], update: (style) => axis.update({ ...axis.config, [key]: style }) }
}

export function canvasTextValue(config: ChartConfig, target: CanvasTextTarget) {
  const key = canvasTextKey(target)
  if (canvasTextCanEdit(target) && key && config.canvasTextOverrides?.[key]?.text != null) return config.canvasTextOverrides[key].text
  if (target.guide === 'size-scale') return config.scatterSizeLegendTitle ?? config.scatterSizeField ?? ''
  if (target.category) return config.categoryLabelOverrides?.[target.category.axis]?.[target.category.key] ?? target.category.text
  if (target.legend) return target.legend.itemId
    ? config.legendItemOverrides?.[target.legend.itemId]?.label ?? target.legend.text
    : config.seriesStyles[target.legend.name]?.legendLabel ?? target.legend.text
  if (target.tick) return target.tick.text
  if (target.graphic) return target.graphic.text
  const axis = canvasAxisConfig(config, target.section).config
  return target.section.endsWith('title') ? axis[target.section.startsWith('x-') ? 'xAxisTitle' : 'yAxisTitle'] : undefined
}

export function updateCanvasText(config: ChartConfig, target: CanvasTextTarget, text: string): ChartConfig {
  if (!canvasTextCanEdit(target)) return config
  if (target.guide === 'size-scale') return { ...config, scatterSizeLegendTitle: text }
  if (target.category) {
    const { axis, key } = target.category
    return { ...config, categoryLabelOverrides: { ...config.categoryLabelOverrides, [axis]: { ...config.categoryLabelOverrides?.[axis], [key]: text } } }
  }
  if (target.legend) {
    const { itemId, name } = target.legend
    return itemId ? { ...config, legendItemOverrides: { ...config.legendItemOverrides, [itemId]: { ...config.legendItemOverrides?.[itemId], label: text } } }
      : { ...config, seriesStyles: { ...config.seriesStyles, [name]: { ...config.seriesStyles[name], legendLabel: text } } }
  }
  const key = canvasTextKey(target)
  if (key) return { ...config, canvasTextOverrides: { ...config.canvasTextOverrides, [key]: { ...config.canvasTextOverrides?.[key], text } } }
  const axis = canvasAxisConfig(config, target.section)
  return axis.update({ ...axis.config, [target.section.startsWith('x-') ? 'xAxisTitle' : 'yAxisTitle']: text })
}

// A grid preview includes inherited scales and fitted dimensions; persist only edited fields.
export function mergeCanvasTextChanges(preview: ChartConfig, next: ChartConfig, current: ChartConfig): ChartConfig {
  const changes = Object.fromEntries((Object.keys(next) as Array<keyof ChartConfig>).filter((key) => next[key] !== preview[key]).map((key) => [key, next[key]]))
  return { ...current, ...changes }
}
