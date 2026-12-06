import type { ChartTextStyle } from '../../../core/types'
import type { ResolvedScene } from '../../../entities/chart/model/ChartScene'
import { canvasTextCanEdit, canvasTextKey, canvasTextStyle, type CanvasTextTarget } from '../../editor/model/canvasTextEditing'
import type { CategoricalLegendItem } from '../../chart-layout/guides/types'

export function editableCanvasAxisLabels(scene: ResolvedScene) {
  const editable = new Map<string, { sourceKey: string; displayText: string; editable: boolean }>()
  const plot = scene.plot
  if (plot.kind === 'distribution' && plot.variant !== 'histogram' && plot.variant !== 'kde') {
    const axis = plot.orientation === 'horizontal' ? 'y' : 'x'
    plot.lanes.forEach((lane) => editable.set(`${axis}:${lane.index}`, { sourceKey: lane.sourceKey, displayText: lane.label, editable: true }))
  } else if (plot.kind === 'heatmap') {
    plot.categories.forEach((category) => editable.set(`x:${category.coordinate}`, { sourceKey: category.coordinate, displayText: category.label, editable: typeof category.value === 'string' }))
    plot.rows.forEach((row) => {
      const value = { sourceKey: row.sourceKey, displayText: row.name, editable: true }
      editable.set(`y:${row.sourceKey}`, value); editable.set(`y:${row.name}`, value)
    })
  } else if ('categories' in plot && 'categoryAxis' in plot) {
    const axis = plot.categoryAxis.orientation === 'horizontal' ? 'x' : 'y'
    plot.categories.forEach((category, index) => {
      const value = { sourceKey: category.value instanceof Date ? category.value.toISOString() : category.coordinate, displayText: category.label, editable: typeof category.value === 'string' }
      editable.set(`${axis}:${category.coordinate}`, value)
      if (plot.categoryAxis.pointInset && !plot.categoryAxis.timeScale) editable.set(`${axis}:${index}`, value)
      if (category.value instanceof Date) editable.set(`${axis}:${+category.value}`, value)
    })
  } else if ('positions' in plot && Array.isArray(plot.positions)) {
    plot.positions.forEach((position, index) => {
      const value = { sourceKey: position.coordinate, displayText: position.label, editable: typeof position.value === 'string' }
      editable.set(`x:${position.coordinate}`, value)
      editable.set(`x:${index}`, value)
    })
  }
  return editable
}

export function canvasLegendTarget(scene: ResolvedScene, item: CategoricalLegendItem): NonNullable<CanvasTextTarget['legend']> {
  const plot = scene.plot
  const sources: Array<{ id: string; name: string }> = plot.kind === 'dual-axis' ? plot.layers.flatMap<{ id: string; name: string }>((layer) => layer.plot.series)
    : 'series' in plot ? plot.series : 'slices' in plot ? plot.slices.map((slice) => ({ id: slice.seriesId, name: slice.name })) : []
  const seriesId = item.target.kind === 'series' ? item.target.seriesId : item.target.kind === 'layer' ? item.target.sourceSeriesId : undefined
  const source = sources.find((series) => series.id === seriesId)
  return { name: item.sourceName ?? source?.name ?? item.label, text: item.label, color: item.color, ...(item.target.kind === 'group' && !item.sourceName ? { itemId: item.id } : {}) }
}

const echartsStyle = (style: Partial<ChartTextStyle>, base?: ChartTextStyle) => ({
  ...(style.color != null ? { color: style.color } : {}),
  ...(style.fontFamily != null ? { fontFamily: style.fontFamily } : {}),
  ...(style.size != null ? { fontSize: style.size } : {}),
  ...(style.color != null ? { color: style.color } : {}),
  ...(style.weight != null ? { fontWeight: style.weight } : {}),
  ...(style.italic != null ? { fontStyle: style.italic ? 'italic' : 'normal' } : {}),
  ...(style.size != null || style.lineHeight != null ? { lineHeight: Math.round((style.size ?? base?.size ?? 18) * (style.lineHeight ?? base?.lineHeight ?? 135) / 100) } : {}),
})
type Graphic = { id?: string; type?: string; style?: Record<string, unknown>; info?: { axis?: 'x' | 'y'; displayCategory?: string; displayValue?: string; selectionTarget?: string }; children?: Graphic[] }
type Axis = { axisLabel?: { formatter?: string | ((value: string | number, index: number) => string); rich?: Record<string, unknown>; [key: string]: unknown } }
const normalized = (text: string) => text.replace(/\s+/g, '')
export function canvasAxisCoordinate(value: string | number, time: boolean) {
  if (time && typeof value === 'string') {
    const parsed = Date.parse(value.replace(' ', 'T'))
    if (Number.isFinite(parsed)) return String(parsed)
  }
  return String(value)
}

export function applyCanvasTextOverrides(option: Record<string, unknown>, scene: ResolvedScene) {
  const config = scene.compatibilityConfig, overrides = config.canvasTextOverrides
  const editable = editableCanvasAxisLabels(scene)
  const targetForAxis = (axis: 'x' | 'y', value: string | number, text: string, right = false): CanvasTextTarget => {
    const category = editable.get(`${axis}:${value}`)
    return { section: right ? 'right-y-axis-labels' : `${axis}-axis-labels`, x: 0, y: 0, ...(category ? { category: { axis, key: category.sourceKey, text: category.displayText, editable: category.editable } } : { tick: { key: String(value), text } }) }
  }
  for (const axis of ['x', 'y'] as const) {
    const axes = option[`${axis}Axis`]
    for (const [index, item] of (Array.isArray(axes) ? axes : [axes]).entries()) {
      const label = (item as Axis | undefined)?.axisLabel
      if (!label || !overrides) continue
      const formatter = label.formatter, rich = { ...label.rich }
      let count = 0
      const styles = new Map<string, string>()
      const section: CanvasTextTarget['section'] = axis === 'y' && index === 1 ? 'right-y-axis-labels' : `${axis}-axis-labels`
      for (const [key, override] of Object.entries(overrides)) {
        if (!key.startsWith(`[${JSON.stringify(section)},`) || !override.style || !Object.keys(override.style).length) continue
        const base = canvasTextStyle(config, { section, x: 0, y: 0 }, 'group').style
        const name = `canvasText${count++}`
        styles.set(key, name); rich[name] = echartsStyle({ ...base, ...override.style })
      }
      label.rich = rich
      label.formatter = (value: string | number, tick: number) => {
        const text = typeof formatter === 'function' ? formatter(value, tick) : typeof formatter === 'string' ? formatter.replaceAll('{value}', String(value)) : String(value)
        const target = targetForAxis(axis, value, text, axis === 'y' && index === 1)
        const key = canvasTextKey(target)!, override = overrides[key]
        if (!override || !text) return text
        const content = canvasTextCanEdit(target) ? override.text ?? text : text
        if (!override.style || !Object.keys(override.style).length) return content
        const name = styles.get(key)
        if (!name) return content
        return content.split('\n').map((line) => `{${name}|${line}}`).join('\n')
      }
    }
  }
  const guide = scene.guides.find((guide) => guide.kind === 'categorical-legend' && guide.visible)
  const items = guide?.kind === 'categorical-legend' ? guide.items.filter((item) => item.visible) : []
  const legends = (Array.isArray(option.legend) ? option.legend : [option.legend]) as Array<{ selectedMode?: boolean; selected?: Record<string, boolean>; data?: Array<string | { name: string; textStyle?: object }>; formatter?: (name: string) => string } | undefined>
  for (const legend of legends) {
    if (!legend) continue
    legend.selectedMode = false
    legend.selected = Object.fromEntries((legend.data ?? []).map((item) => [typeof item === 'string' ? item : item.name, true]))
    if (overrides) legend.data = legend.data?.map((data) => {
      const entry = typeof data === 'string' ? { name: data } : data
      const label = legend.formatter?.(entry.name) ?? entry.name
      const item = items.find((item) => item.sourceName === entry.name) ?? items.find((item) => normalized(item.label) === normalized(label))
      if (!item) return entry
      const target: CanvasTextTarget = { section: 'legend', x: 0, y: 0, legend: canvasLegendTarget(scene, item) }
      const override = overrides[canvasTextKey(target)!]
      return override?.style ? { ...entry, textStyle: { ...entry.textStyle, ...echartsStyle(override.style, config.legendText) } } : entry
    })
  }
  const patchGraphic = (graphic: Graphic, target: CanvasTextTarget) => {
    const override = overrides?.[canvasTextKey(target)!]
    if (graphic.type === 'text' && graphic.style && override) {
      const patch = echartsStyle(override.style ?? {}, canvasTextStyle(config, target, 'group').style)
      const { color, ...typography } = patch as Record<string, unknown>
      graphic.style = { ...graphic.style, ...typography, ...(color != null && !graphic.style.stroke ? { fill: color } : {}), ...(override.text != null && canvasTextCanEdit(target) ? { text: override.text } : {}) }
    }
    graphic.children?.forEach((child) => patchGraphic(child, target))
  }
  const visit = (graphic: Graphic) => {
    const info = graphic.info
    if (info?.selectionTarget === 'category-label' && info.axis) patchGraphic(graphic, { section: `${info.axis}-axis-labels`, x: 0, y: 0, category: { axis: info.axis, key: info.displayCategory!, text: info.displayValue ?? '', editable: [...editable.values()].find((category) => category.sourceKey === info.displayCategory)?.editable ?? false } })
    else if (graphic.id?.startsWith('calendar-category:') && graphic.id.endsWith(':label')) {
      const value = graphic.id.slice('calendar-category:'.length, -':label'.length)
      const axis = 'categoryAxis' in scene.plot && scene.plot.categoryAxis.orientation === 'vertical' ? 'y' : 'x'
      patchGraphic(graphic, targetForAxis(axis, value, String(graphic.style?.text ?? '')))
    } else if (graphic.id?.match(/^(?:color|categorical)-legend:/)) {
      const item = items.find((item) => graphic.id?.slice(graphic.id.indexOf(':') + 1) === item.id)
      if (item) patchGraphic(graphic, { section: 'legend', x: 0, y: 0, legend: canvasLegendTarget(scene, item) })
    } else if (graphic.type === 'text' && graphic.id) patchGraphic(graphic, { section: graphic.id.startsWith('slope-scale:') ? 'y-axis-labels' : 'legend', x: 0, y: 0, graphic: { id: graphic.id, text: String(graphic.style?.text ?? '') } })
    graphic.children?.forEach(visit)
  }
  if (overrides) (option.graphic as Graphic[] | undefined)?.forEach(visit)
  const series = option.series as Array<{ name?: string; yAxisIndex?: number; renderItem?: (...args: unknown[]) => Graphic }> | undefined
  if (overrides) series?.forEach((item) => {
    const axis = item.name === '__x-axis-edge-affixes' ? 'x' : item.name === '__y-axis-edge-affixes' ? 'y' : undefined
    if (!axis || !item.renderItem) return
    const render = item.renderItem
    item.renderItem = (...args) => {
      const graphic = render(...args), api = args[1] as { value(index: number): string | number }
      const section = axis === 'y' && item.yAxisIndex === 1 ? 'right-y-axis-labels' : `${axis}-axis-labels` as const
      patchGraphic(graphic, { section, x: 0, y: 0, tick: { key: String(api.value(axis === 'x' ? 0 : 1)), text: '' } })
      return graphic
    }
  })
}
