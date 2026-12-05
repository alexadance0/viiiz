import { getSeriesColor, seriesColorSource } from '../../../core/seriesColor'
import { activeLineColorDistribution } from '../../../core/lineSeriesColors'
import { referenceAxesCompatible, supportsPanelReference } from '../../../core/referenceLines'
import type { ChartConfig, DataTable } from '../../../core/types'
import { canvasObjectFrame, remapCanvasObjects } from './canvasObjectLayout'
import { isNormalizedStackedChart } from '../../../core/chartKinds'
import { chartTableForConfig } from '../../../core/chartData'
import { prepareVisibleChartData } from '../../../core/chartScale'

export function panelReferenceConfig(grid: NonNullable<ChartConfig['multiples']>, index: number, table?: DataTable): ChartConfig {
  let target = grid.panels[index]!.config
  if (table) for (const [sourceIndex, panel] of grid.panels.entries()) {
    if (!panel || sourceIndex === index) continue
    if (![...panel.config.annotations, ...(panel.config.decorations ?? [])].some((item) => item.repeatInPanels)) continue
    const frame = target.annotationLayout ?? canvasObjectFrame(table, target)
    const projected = remapCanvasObjects(panel.config.annotations, panel.config.decorations, panel.config.annotationLayout ?? canvasObjectFrame(table, panel.config), frame)
    const ids = new Set([...target.annotations, ...(target.decorations ?? [])].map((item) => item.id))
    const annotations = projected.annotations.filter((item) => item.repeatInPanels && !ids.has(item.id))
    const decorations = (projected.decorations ?? []).filter((item) => item.repeatInPanels && !ids.has(item.id))
    if (annotations.length || decorations.length) target = { ...target, annotationLayout: frame, annotations: [...target.annotations, ...annotations], decorations: [...(target.decorations ?? []), ...decorations] }
  }
  if (!supportsPanelReference(target)) return target
  const unit = (config: ChartConfig) => isNormalizedStackedChart(config.kind) || config.valueMode === 'percent' ? 'percent' : config.kind === 'indexed-line' ? 'index' : 'absolute'
  const panelReferenceLines = grid.panels.flatMap((panel, sourceIndex) => {
    if (!panel || sourceIndex === index || !supportsPanelReference(panel.config) || (table ? !referenceAxesCompatible(table, panel.config, target) : panel.config.xField !== target.xField) || unit(panel.config) !== unit(target)) return []
    const repeating = Object.entries(panel.config.seriesStyles).filter(([, style]) => style.repeatInPanels)
    if (!repeating.length) return []
    const names = table ? prepareVisibleChartData(chartTableForConfig(table, panel.config), panel.config).series.map((series) => series.name) : panel.config.seriesOrder ?? panel.config.yFields
    return repeating.filter(([name]) => names.includes(name)).map(([name, style]) => ({
    id: `${panel.id}:${name}`, name, source: { ...panel.config, multiples: undefined, panelReferenceLines: undefined },
    style: { ...style, color: style.color ?? getSeriesColor(panel.config, name, Math.max(0, names.indexOf(name))), lineWidth: style.lineWidth ?? 3, lineType: style.lineType ?? 'solid', showMarker: style.showMarker ?? false },
    }))
  })
  return panelReferenceLines.length ? { ...target, panelReferenceLines, seriesStyles: { ...target.seriesStyles, ...Object.fromEntries(panelReferenceLines.map((reference) => [`reference:${reference.id}`, reference.style])) } } : target
}

/** New panels inherit row colors by name, independently of palette position. */
export function inheritPanelSeriesColors(table: DataTable, grid: NonNullable<ChartConfig['multiples']>, config: ChartConfig): ChartConfig {
  const names = new Set(prepareVisibleChartData(chartTableForConfig(table, config), config).series.map((series) => series.name))
  const colors = new Map<string, { color: string; explicit: boolean }>()
  for (const panel of grid.panels) {
    if (!panel) continue
    prepareVisibleChartData(chartTableForConfig(table, panel.config), panel.config).series.forEach(({ name }, index) => {
      if (!names.has(name)) return
      const explicit = seriesColorSource(panel.config.seriesStyles[name]) === 'custom'
      if (!colors.has(name) || explicit && !colors.get(name)!.explicit) colors.set(name, { color: getSeriesColor(panel.config, name, index), explicit })
    })
  }
  const matches = [...colors].filter(([name, { color }]) => config.seriesStyles[name]?.color !== color)
  if (!matches.length) return config
  return { ...config, seriesStyles: { ...config.seriesStyles, ...Object.fromEntries(matches.map(([name, { color, explicit }]) => [name, { ...config.seriesStyles[name], color, linkedPaletteColor: explicit ? undefined : true }])) } }
}

/** Apply a row's edited color to the same row in every panel, retaining local appearance. */
export function syncPanelSeriesColors(table: DataTable, grid: NonNullable<ChartConfig['multiples']>, previous: ChartConfig, edited: ChartConfig) {
  if (previous.seriesStyles === edited.seriesStyles && previous.palette === edited.palette && previous.color === edited.color && previous.barFillColor === edited.barFillColor && previous.seriesOrder === edited.seriesOrder && previous.seasonalMutedColor === edited.seasonalMutedColor && previous.seasonalAccentYears === edited.seasonalAccentYears) return grid
  const names = (config: ChartConfig) => prepareVisibleChartData(chartTableForConfig(table, config), config).series.map((series) => series.name)
  const previousNames = names(previous)
  const paletteChanged = previous.palette !== edited.palette || previous.color !== edited.color
  const dataColors = activeLineColorDistribution(edited)
  const colors = new Map(names(edited).flatMap((name, index) => {
    const color = getSeriesColor(edited, name, index)
    const before = previous.seriesStyles[name], after = edited.seriesStyles[name]
    const source = seriesColorSource(after)
    // An automatic color driven by this panel's data has no shared palette slot.
    if (dataColors && source === 'automatic') return []
    const sourceChanged = after?.color !== before?.color || after?.paletteColorIndex !== before?.paletteColorIndex || after?.linkedPaletteColor !== before?.linkedPaletteColor
    return color !== getSeriesColor(previous, name, Math.max(0, previousNames.indexOf(name))) || sourceChanged ? [[name, { color, linked: source !== 'custom' }] as const] : []
  }))
  if (!colors.size) return grid
  return { ...grid, panels: grid.panels.map((panel) => {
    if (!panel) return null
    const matches = names(panel.config).filter((name) => {
      const style = panel.config.seriesStyles[name]
      const target = colors.get(name)
      return target && (style?.color !== target.color || Boolean(style?.linkedPaletteColor) !== target.linked)
        && (!paletteChanged || seriesColorSource(style) === 'automatic')
    })
    if (!matches.length) return panel
    return { ...panel, config: { ...panel.config, seriesStyles: { ...panel.config.seriesStyles, ...Object.fromEntries(matches.map((name) => {
      const { linked, color } = colors.get(name)!
      const { paletteColorIndex: _sample, linkedPaletteColor: _linked, ...style } = panel.config.seriesStyles[name] ?? {}
      return [name, { ...style, color, ...(linked ? { linkedPaletteColor: true as const } : {}) }]
    })) } } }
  }) }
}

/** Keep repeated objects linked while preserving each panel's own plot coordinates and objects. */
export function syncRepeatedPanelItems(table: DataTable, grid: NonNullable<ChartConfig['multiples']>, sourceIndex: number, edited: ChartConfig) {
  const previous = panelReferenceConfig(grid, sourceIndex, table)
  // Copies expose temporary style keys; only their owning row is persisted.
  const styles = { ...edited.seriesStyles }
  const viewKeys = new Set(['seriesStyles', 'panelReferenceLines', 'canvasWidth', 'canvasHeight', 'annotations', 'decorations', 'annotationLayout'])
  const rowEdit = [...new Set([...Object.keys(previous), ...Object.keys(edited)])].every((key) => viewKeys.has(key) || JSON.stringify(previous[key as keyof ChartConfig]) === JSON.stringify(edited[key as keyof ChartConfig]))
  for (const reference of previous.panelReferenceLines ?? []) {
    const key = `reference:${reference.id}`, before = previous.seriesStyles[key], after = styles[key]
    delete styles[key]
    if (!rowEdit || JSON.stringify(before) === JSON.stringify(after)) continue
    const origin = grid.panels.findIndex((panel) => panel && `${panel.id}:${reference.name}` === reference.id)
    const panel = grid.panels[origin]
    if (!panel) continue
    const patch = after ? Object.fromEntries([...new Set([...Object.keys(before ?? {}), ...Object.keys(after)])].filter((field) => JSON.stringify(before?.[field as keyof typeof before]) !== JSON.stringify(after[field as keyof typeof after])).map((field) => [field, after[field as keyof typeof after]])) : undefined
    const style = patch ? Object.fromEntries(Object.entries({ ...panel.config.seriesStyles[reference.name], ...patch }).filter(([, value]) => value !== undefined)) : { repeatInPanels: true }
    const next = { ...panel.config, seriesStyles: { ...panel.config.seriesStyles, [reference.name]: style } }
    grid = syncPanelSeriesColors(table, grid, panel.config, next)
    grid = { ...grid, panels: grid.panels.map((item, index) => index === origin && item ? { ...item, config: { ...item.config, seriesStyles: { ...item.config.seriesStyles, [reference.name]: style } } } : item) }
  }
  for (const [name, style] of Object.entries(grid.panels[sourceIndex]?.config.seriesStyles ?? {})) {
    if (JSON.stringify(styles[name]) === JSON.stringify(previous.seriesStyles[name])) styles[name] = style
  }
  edited = { ...edited, seriesStyles: styles }
  const { panelReferenceLines: _references, ...next } = edited
  const deselected = new Set([...next.annotations, ...(next.decorations ?? [])].filter((item) => item.repeatInPanels === false).map((item) => item.id))
  next.decorations = next.decorations?.map((item) => item.startAnchor?.annotationId && deselected.has(item.startAnchor.annotationId) || item.endAnchor?.annotationId && deselected.has(item.endAnchor.annotationId) ? { ...item, repeatInPanels: false } : item)
  const repeated = new Set([...next.annotations, ...(next.decorations ?? [])].filter((item) => item.repeatInPanels).map((item) => item.id))
  let size = -1
  while (size !== repeated.size) {
    size = repeated.size
    for (const item of next.decorations ?? []) {
      if (item.repeatInPanels === false) continue
      if (repeated.has(item.id) || item.startAnchor?.annotationId && repeated.has(item.startAnchor.annotationId) || item.endAnchor?.annotationId && repeated.has(item.endAnchor.annotationId)) {
        repeated.add(item.id)
        if (item.startAnchor?.annotationId) repeated.add(item.startAnchor.annotationId)
        if (item.endAnchor?.annotationId) repeated.add(item.endAnchor.annotationId)
      }
    }
  }
  const removed = new Set([...previous.annotations, ...(previous.decorations ?? [])].filter((item) => item.repeatInPanels && !repeated.has(item.id)).map((item) => item.id))
  const source = { ...next, annotations: next.annotations.map((item) => repeated.has(item.id) ? { ...item, repeatInPanels: true } : item), decorations: next.decorations?.map((item) => repeated.has(item.id) ? { ...item, repeatInPanels: true } : item) }
  const linkedGrid = syncPanelSeriesColors(table, grid, previous, source)
  return { ...linkedGrid, panels: linkedGrid.panels.map((panel, index) => {
    if (!panel) return null
    if (index === sourceIndex) return { ...panel, config: source }
    if (!repeated.size && !removed.size) return panel
    const frame = panel.config.annotationLayout ?? canvasObjectFrame(table, panel.config)
    const projected = remapCanvasObjects(source.annotations, source.decorations, source.annotationLayout ?? canvasObjectFrame(table, source), frame)
    return { ...panel, config: { ...panel.config,
      annotationLayout: frame,
      annotations: [...panel.config.annotations.filter((item) => !repeated.has(item.id) && !removed.has(item.id)), ...projected.annotations.filter((item) => repeated.has(item.id))],
      decorations: [...(panel.config.decorations ?? []).filter((item) => !repeated.has(item.id) && !removed.has(item.id)), ...(projected.decorations ?? []).filter((item) => repeated.has(item.id))],
    } }
  }) }
}
