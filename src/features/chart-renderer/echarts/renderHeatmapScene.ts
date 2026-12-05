import { renderColorScale } from './renderColorScale'
import { nativeGraphicTextStyle, renderNativeBarScene } from './renderBarScene'
import type { ResolvedHeatmapScene } from '../../chart-types/heatmap/layout'
import { measureTextWidth } from '../../../core/textMetrics'
import { verticalAxisLabelPlacement } from '../../chart-layout/axisLabelPlacement'
import { formatDateLabel } from '../../../core/chartDateAxis'
import { tooltipTable } from './chartTooltip'

export function renderHeatmapScene(scene: ResolvedHeatmapScene): Record<string, unknown> {
  const calendar = scene.compatibilityConfig.kind === 'calendar-heatmap'
  const hiddenValueAxis = { ...scene.plot.rowAxis, id: 'value', channel: 'value' as const, labels: { ...scene.plot.rowAxis.labels, visible: false }, line: { visible: false }, ticks: { ...scene.plot.rowAxis.ticks, visible: false }, title: scene.plot.rowAxis.title ? { ...scene.plot.rowAxis.title, visible: false } : undefined }
  const fake = { ...scene, guides: scene.guides.filter((guide) => guide.kind === 'categorical-legend'), plot: { kind: 'bar' as const, categoryPlacement: 'band' as const, orientation: 'vertical' as const, stacking: 'none' as const, categories: calendar ? [] : scene.plot.categories, categoryAxis: scene.plot.categoryAxis, valueAxis: hiddenValueAxis, valueDomain: { min: 0, max: 1, step: 1 }, barWidth: 100, seriesGap: 0, series: [] } }
  const option = renderNativeBarScene(fake)
  const rowAxis = scene.plot.rowAxis, side = rowAxis.placement.kind === 'side' ? rowAxis.placement.side : 'left'
  const rowLabelPlacement = verticalAxisLabelPlacement(side as 'left' | 'right', rowAxis.labels.size, rowAxis.labels.gap, rowAxis.ticks.visible ? rowAxis.ticks.length : 0, scene.compatibilityConfig.categoryAxisLabelAlignment)
  const calendarLabels = (scene.geometry.heatmap.calendarLabels ?? []).map(({ id, x, y, text, style, align }) => ({
    id, type: 'text', silent: true, z: 10, style: { ...nativeGraphicTextStyle(style), x, y, text, align, verticalAlign: 'middle' },
  }))
  const cells = scene.plot.rows.flatMap((row) => row.cells)
  const data = cells.map((cell) => ({
    value: [cell.columnIndex, cell.rowIndex, cell.value],
    elementId: cell.id, datumId: cell.datumId, seriesId: cell.seriesId, elementKey: cell.legacyKey,
    sourceSeriesName: scene.plot.rows[cell.rowIndex]?.sourceKey,
    displayCategory: cell.displayCategory, displayValue: cell.displayValue, displayColor: cell.color,
  }))
  const cellSeries = {
    id: 'heatmap-cells', name: 'Тепловая карта', type: 'custom', coordinateSystem: 'none', triggerEvent: true, clip: true, z: 5,
    ...(calendar ? { animation: false } : {}),
    data,
    renderItem: ({ dataIndex }: { dataIndex: number }) => {
      const cell = cells[dataIndex], bounds = cell && scene.geometry.heatmap.cells[cell.id]
      if (!bounds) return null
      const gap = calendar ? Math.min(scene.plot.cellGap, bounds.width / 2, bounds.height / 2) : scene.plot.cellGap
      const inset = gap / 2
      const shape = { x: bounds.x + inset, y: bounds.y + inset, width: Math.max(0, bounds.width - gap), height: Math.max(0, bounds.height - gap) }
      const mark = { type: 'rect', shape, style: { fill: cell.color }, emphasis: { style: { fill: cell.color, stroke: scene.compatibilityConfig.axisLineColor, lineWidth: 1 } } }
      const labelWidth = Math.max(1, shape.width - 8), labelHeight = Math.max(1, shape.height - 6)
      const lineHeight = Math.round(cell.label.style.size * cell.label.style.lineHeight / 100)
      const info = data[dataIndex]
      if (!cell.label.visible || labelWidth < 8 || labelHeight < lineHeight) return { ...mark, info }

      const naturalWidth = measureTextWidth(cell.label.text, cell.label.style.size, cell.label.style.fontFamily, cell.label.style.weight)
      const label = { type: 'text', style: {
        x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2, text: cell.label.text,
        ...nativeGraphicTextStyle(cell.label.style), fill: cell.label.color, align: 'center', verticalAlign: 'middle',
        ...(naturalWidth > labelWidth ? { width: labelWidth, height: labelHeight, overflow: 'break', lineOverflow: 'truncate', ellipsis: '…' } : {}),
      } }
      return { type: 'group', info, clipPath: { type: 'rect', shape }, children: [mark, label] }
    },
  }
  const guide = scene.guides.find((item) => item.kind === 'color-scale'), scale = scene.geometry.heatmap.scale
  const scaleGraphics = renderColorScale(guide, scale, scene.compatibilityConfig)
  const rowGrid = calendar || !scene.compatibilityConfig.showHorizontalGrid ? [] : scene.plot.rows.map((row, index) => { const y = scene.geometry.plot.y + (index + .5) * scene.geometry.plot.height / Math.max(1, scene.plot.rows.length); return { id: `heatmap-row-grid:${row.id}`, type: 'line', silent: true, z: 1, shape: { x1: scene.geometry.plot.x, y1: y, x2: scene.geometry.plot.x + scene.geometry.plot.width, y2: y }, style: { stroke: scene.compatibilityConfig.gridColor, lineWidth: scene.compatibilityConfig.gridWidth, lineDash: scene.compatibilityConfig.gridType === 'dashed' ? [6, 4] : scene.compatibilityConfig.gridType === 'dotted' ? [2, 3] : undefined } } })
  const rowLineHeight = Math.round(rowAxis.labels.style.size * rowAxis.labels.style.lineHeight / 100)
  const rowHeight = scene.geometry.plot.height / Math.max(1, scene.plot.rows.length)
  const rowLabelInterval = Math.max(0, Math.ceil(rowLineHeight / Math.max(1, rowHeight)) - 1)
  const rowLayouts = scene.plot.rows.flatMap((row) => { const bounds = scene.geometry.elements[`row-label:${row.id}`]; return bounds ? [{ axis: 'y' as const, category: row.sourceKey, left: bounds.x, top: bounds.y + (bounds.height - rowLineHeight) / 2, width: bounds.width, size: rowAxis.labels.style.size, rotation: 0, style: { ...rowAxis.labels.style, align: rowLabelPlacement.align } }] : [] })
  const rowHits = scene.plot.rows.flatMap((row) => { const bounds = scene.geometry.elements[`row-label:${row.id}`]; return bounds ? [{ rect: bounds, info: { elementKey: `category-label:y:${row.sourceKey}`, sourceSeriesName: '', displayCategory: row.sourceKey, displayValue: row.name, selectionTarget: 'category-label' as const, axis: 'y' as const } }] : [] })
  const tooltip = { trigger: 'item', formatter: ({ dataIndex }: { dataIndex?: number }) => {
    const cell = cells[dataIndex ?? -1]
    if (!cell) return ''
    const category = scene.plot.categories[cell.columnIndex], row = scene.plot.rows[cell.rowIndex]
    const config = scene.compatibilityConfig
    const title = category?.label || (category?.value instanceof Date ? formatDateLabel(category.value, scene.document.data.table.timeProfiles?.[config.xField], config.dateLabelFormat, true).replace('\n', ' ') : String(category?.value ?? cell.displayCategory))
    return tooltipTable(title, [{ name: row.sourceKey, label: row.name, value: cell.displayValue, color: cell.color }])
  } }
  return { ...option, legend: { show: false }, tooltip, yAxis: { type: 'category', data: scene.plot.rows.map((row) => row.name), inverse: true, position: side, name: '', axisLabel: { show: rowAxis.labels.visible, interval: rowLabelInterval, ...rowLabelPlacement, color: rowAxis.labels.style.color, fontFamily: rowAxis.labels.style.fontFamily, fontSize: rowAxis.labels.style.size, fontWeight: rowAxis.labels.style.weight }, axisLine: { show: rowAxis.line.visible }, axisTick: { show: rowAxis.ticks.visible, length: rowAxis.ticks.length, alignWithLabel: true }, splitLine: { show: false }, triggerEvent: true }, series: [cellSeries], graphic: [...((option.graphic as unknown[]) ?? []), ...rowGrid, ...calendarLabels, ...scaleGraphics], nativeCategoryLayouts: [...((option.nativeCategoryLayouts as unknown[]) ?? []), ...rowLayouts], nativeSelectionHits: [...((option.nativeSelectionHits as unknown[]) ?? []), ...rowHits] }
}
