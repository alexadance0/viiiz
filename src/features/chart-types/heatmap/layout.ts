import { layoutColorScale } from '../../chart-layout/guides/colorScale'
import { measureTextWidth } from '../../../core/textMetrics'
import type { ChartConfig } from '../../../core/types'
import type { NativeHeatmapChartScene, ResolvedHeatmapGeometry, ResolvedScene } from '../../../entities/chart/model/ChartScene'
import type { Rect } from '../../chart-layout/geometry'
import type { LayoutReservation } from '../../chart-layout/reservations'
import { resolveNativeCartesianScene } from '../bar/layout'
import { calendarDayMs, calendarWeekday, calendarYearStart } from './calendar'

export type ResolvedHeatmapScene = ResolvedScene & NativeHeatmapChartScene & { geometry: ResolvedScene['geometry'] & { heatmap: ResolvedHeatmapGeometry } }

const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
const weekdays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']

function calendarSections(plotHeight: number, count: number, style: ChartConfig['axisLabelText'], showMonths: boolean) {
  const showYears = count > 1
  const gap = showYears ? Math.min(18, plotHeight / count * .08) : 0
  const sectionHeight = (plotHeight - (count - 1) * gap) / count
  const yearHeight = showYears ? Math.min(style.size + 10, sectionHeight * .22) : 0
  const monthHeight = showMonths ? Math.min(style.size + 8, sectionHeight * .22) : 0
  const fit = (size: number, height: number) => Math.max(1, Math.min(size, Math.floor(height - 4)))
  const yearStyle = { ...style, size: fit(style.size + 2, yearHeight), weight: 700 }
  const monthStyle = { ...style, size: fit(style.size, monthHeight) }
  return { gap, sectionHeight, yearHeight, monthHeight, yearStyle, monthStyle, headerHeight: yearHeight + monthHeight }
}

function layoutCalendar(scene: NativeHeatmapChartScene, plot: Rect) {
  const config = scene.compatibilityConfig
  const cells: Record<string, Rect> = {}
  const calendarLabels: NonNullable<ResolvedHeatmapGeometry['calendarLabels']> = []
  const years = [...new Set(scene.plot.categories.map(({ value }) => new Date(Number(value)).getUTCFullYear()))]
  if (!years.length) return { cells, calendarLabels }
  const xStyle = config.xAxisLabelText ?? config.axisLabelText
  const yStyle = config.yAxisLabelText ?? config.axisLabelText
  const showMonths = config.showXAxisLabels !== false
  const showWeekdays = config.showYAxisLabels !== false
  const weekdayWidth = showWeekdays ? Math.max(...weekdays.map((day) => measureTextWidth(day, yStyle.size, yStyle.fontFamily, yStyle.weight))) + 8 : 0
  const { gap, sectionHeight, yearHeight, monthHeight, yearStyle, monthStyle, headerHeight } = calendarSections(plot.height, years.length, xStyle, showMonths)
  // A leap year beginning on Sunday can span 54 Monday-first weeks.
  const weekWidth = Math.max(0, plot.width - weekdayWidth) / 54
  const weekdayHeight = Math.max(0, sectionHeight - headerHeight) / weekdays.length
  const squareCells = config.calendarSquareCells && years.length === 1
  const width = squareCells ? Math.min(weekWidth, weekdayHeight) : weekWidth
  const height = squareCells ? width : weekdayHeight
  if (!width || !height) return { cells, calendarLabels }
  const rows = new Map(years.map((year, index) => [year, plot.y + index * (sectionHeight + gap)]))
  const cellX = plot.x + weekdayWidth
  for (const [year, y] of rows) {
    if (yearHeight) calendarLabels.push({ id: `calendar-year:${year}`, x: plot.x, y: y + yearHeight / 2, text: String(year), style: yearStyle, align: 'left' })
    if (showMonths) {
      const start = new Date(calendarYearStart(year))
      let right = cellX
      months.forEach((text, month) => {
        const date = new Date(start)
        date.setUTCMonth(month)
        const week = Math.floor(((date.getTime() - start.getTime()) / calendarDayMs + calendarWeekday(start.getTime())) / 7)
        const x = cellX + week * width
        const labelWidth = measureTextWidth(text, monthStyle.size, monthStyle.fontFamily, monthStyle.weight)
        if (x < right || x + labelWidth > plot.x + plot.width) return
        calendarLabels.push({ id: `calendar-month:${year}:${month}`, x, y: y + yearHeight + monthHeight / 2, text, style: monthStyle, align: 'left' })
        right = x + labelWidth + 8
      })
    }
    if (showWeekdays && height * 2 >= yStyle.size + 2) weekdays.forEach((text, day) => {
      if (height < yStyle.size + 2 && day % 2) return
      calendarLabels.push({ id: `calendar-weekday:${year}:${day}`, x: cellX - 6, y: y + headerHeight + (day + .5) * height, text, style: yStyle, align: 'right' })
    })
  }
  for (const cell of scene.plot.rows[0]?.cells ?? []) {
    const day = Number(scene.plot.categories[cell.columnIndex].value)
    const year = new Date(day).getUTCFullYear()
    const start = calendarYearStart(year)
    const week = Math.floor(((day - start) / calendarDayMs + calendarWeekday(start)) / 7)
    cells[cell.id] = { x: cellX + week * width, y: rows.get(year)! + headerHeight + calendarWeekday(day) * height, width, height }
  }
  return { cells, calendarLabels }
}

function layoutCalendarMatrix(scene: NativeHeatmapChartScene, plot: Rect) {
  const config = scene.compatibilityConfig
  const byYear = config.calendarHeatmapLayout === 'month-years'
  const dates = scene.plot.categories.map(({ value }) => new Date(Number(value)))
  const cells: Record<string, Rect> = {}
  const calendarLabels: NonNullable<ResolvedHeatmapGeometry['calendarLabels']> = []
  if (!dates.length) return { cells, calendarLabels }

  const years = [...new Set(dates.map((date) => date.getUTCFullYear()))]
  const rows = byYear ? years.toSorted((a, b) => b - a) : Array.from({ length: 31 }, (_, index) => index + 1)
  const sections = byYear ? [null] : years
  const rowIndices = new Map(rows.map((row, index) => [row, index]))
  const xStyle = config.xAxisLabelText ?? config.axisLabelText
  const yStyle = config.yAxisLabelText ?? config.axisLabelText
  const showMonths = config.showXAxisLabels !== false
  const showRows = config.showYAxisLabels !== false
  const labelWidth = (labels: readonly string[], style: typeof xStyle) =>
    Math.max(...labels.map((label) => measureTextWidth(label, style.size, style.fontFamily, style.weight)))
  const { gap, sectionHeight, yearHeight, monthHeight, yearStyle, monthStyle, headerHeight } = calendarSections(plot.height, sections.length, xStyle, showMonths)
  const left = showRows ? labelWidth(rows.map(String), yStyle) + 8 : 0
  const width = Math.max(0, plot.width - left) / months.length
  const height = Math.max(0, sectionHeight - headerHeight) / rows.length
  if (!width || !height) return { cells, calendarLabels }
  const x = plot.x + left
  const sectionTops = new Map(sections.map((year, index) => [year, plot.y + index * (sectionHeight + gap)]))
  const monthStride = Math.max(1, Math.ceil((labelWidth(months, monthStyle) + 4) / width))
  const rowStride = Math.max(1, Math.ceil((yStyle.size + 2) / height))
  for (const [year, sectionTop] of sectionTops) {
    const headingY = sectionTop + yearHeight + monthHeight / 2
    if (yearHeight) calendarLabels.push({ id: `calendar-matrix-year:${year}`, text: String(year), style: yearStyle, align: 'left', x: plot.x, y: sectionTop + yearHeight / 2 })
    if (showMonths) months.forEach((text, index) => {
      if (index % monthStride === 0) calendarLabels.push({ id: `calendar-matrix-month:${year ?? ''}:${index}`, text, style: monthStyle, align: 'center', x: x + (index + .5) * width, y: headingY })
    })
    if (showRows) rows.forEach((row, index) => {
      if (index % rowStride === 0) calendarLabels.push({ id: `calendar-matrix-row:${row}:${year ?? ''}`, text: String(row), style: yStyle, align: 'right', x: x - 6, y: sectionTop + headerHeight + (index + .5) * height })
    })
  }
  for (const cell of scene.plot.rows[0]?.cells ?? []) {
    const date = dates[cell.columnIndex]
    const year = date.getUTCFullYear()
    const row = byYear ? year : date.getUTCDate()
    const sectionTop = sectionTops.get(byYear ? null : year)!
    cells[cell.id] = { x: x + date.getUTCMonth() * width, y: sectionTop + headerHeight + rowIndices.get(row)! * height, width, height }
  }
  return { cells, calendarLabels }
}

export function resolveNativeHeatmapScene(scene: NativeHeatmapChartScene): ResolvedHeatmapScene {
  const calendar = scene.compatibilityConfig.kind === 'calendar-heatmap'
  const rowStyle = scene.plot.rowAxis.labels.style
  const rowLabelWidth = scene.plot.rowAxis.labels.visible ? Math.ceil(Math.max(0, ...scene.plot.rows.map((row) => measureTextWidth(row.name, rowStyle.size, rowStyle.fontFamily, rowStyle.weight)))) : 0
  const outerAligned = scene.compatibilityConfig.categoryAxisLabelAlignment === 'outer'
  const rowWidth = rowLabelWidth ? rowLabelWidth + scene.plot.rowAxis.labels.gap + (scene.plot.rowAxis.ticks.visible ? Math.max(0, scene.plot.rowAxis.ticks.length - scene.plot.rowAxis.labels.gap) : 0) : 0
  const rowAxis = { ...scene.plot.rowAxis, labels: { ...scene.plot.rowAxis.labels, size: rowLabelWidth } }
  const reservations: LayoutReservation[] = []
  if (rowWidth && scene.plot.rowAxis.placement.kind === 'side') reservations.push({ id: 'axis:row', side: scene.plot.rowAxis.placement.side, size: rowWidth, gap: 0, mode: 'outside', priority: 50 })
  const guide = scene.guides.find((item) => item.kind === 'color-scale')
  const hiddenValueAxis = { ...rowAxis, id: 'value', channel: 'value' as const, labels: { ...rowAxis.labels, visible: false }, line: { visible: false }, ticks: { ...rowAxis.ticks, visible: false }, title: rowAxis.title ? { ...rowAxis.title, visible: false } : undefined }
  const fake = { ...scene, guides: scene.guides.filter((guide) => guide.kind === 'categorical-legend' || guide.kind === 'color-scale'), plot: { kind: 'bar' as const, categoryPlacement: 'band' as const, orientation: 'vertical' as const, stacking: 'none' as const, categories: calendar ? [] : scene.plot.categories, categoryAxis: scene.plot.categoryAxis, valueAxis: hiddenValueAxis, valueDomain: { min: 0, max: 1, step: 1 }, barWidth: 100, seriesGap: 0, series: [] } }
  const base = resolveNativeCartesianScene(fake, reservations)
  const plot = base.geometry.plot, rows = Math.max(1, scene.plot.rows.length)
  const layout = scene.compatibilityConfig.calendarHeatmapLayout
  const calendarGeometry = calendar ? layout === 'month-days' || layout === 'month-years' ? layoutCalendarMatrix(scene, plot) : layoutCalendar(scene, plot) : undefined
  const cells: Record<string, Rect> = calendarGeometry?.cells ?? {}
  let categoryAxis = base.plot.categoryAxis
  if (!calendar) {
    const columns = Math.max(1, scene.plot.categories.length)
    const bands = scene.plot.categories.map((_, index) => ({ start: index / columns, end: (index + 1) / columns }))
    const timeScale = categoryAxis.timeScale
    if (timeScale) {
      const dates = scene.plot.categories.map(({ value }, index) => ({ time: Number(value), index })).sort((a, b) => a.time - b.time)
      const maxWidth = dates.length > 1 ? (timeScale.max - timeScale.min) / (dates.length - 1) : calendarDayMs
      let { min, max } = timeScale
      dates.forEach(({ time, index }, order) => {
        const before = dates[order - 1]?.time ?? -Infinity
        const after = dates[order + 1]?.time ?? Infinity
        const half = Math.min(maxWidth, time - before, after - time) / 2
        const start = time - half, end = time + half
        bands[index] = { start, end }
        min = Math.min(min, start)
        max = Math.max(max, end)
      })
      // The dates are cell centers. Extend the display domain without changing the calendar tick plan.
      categoryAxis = { ...categoryAxis, timeScale: { ...timeScale, min, max } }
      const span = Math.max(1, max - min)
      bands.forEach((band, index) => {
        band.start = (band.start - min) / span
        band.end = (band.end - min) / span
        const label = base.geometry.elements[`category-label:${scene.plot.categories[index].id}`]
        if (label) label.x = plot.x + plot.width * (band.start + band.end) / 2 - label.width / 2
      })
    }
    scene.plot.rows.forEach((row, rowIndex) => row.cells.forEach((cell, columnIndex) => {
      const { start, end } = bands[columnIndex]
      cells[cell.id] = { x: plot.x + plot.width * start, y: plot.y + plot.height * rowIndex / rows, width: plot.width * (end - start), height: plot.height / rows }
    }))
  }
  const rowRail = base.geometry.reservations['axis:row']
  const rowSide = scene.plot.rowAxis.placement.kind === 'side' ? scene.plot.rowAxis.placement.side : 'left'
  const rowLabelX = rowRail ? rowRail.x + (rowSide === 'right' && !outerAligned ? scene.plot.rowAxis.labels.gap : 0) : 0
  scene.plot.rows.forEach((row, rowIndex) => { if (rowRail) base.geometry.elements[`row-label:${row.id}`] = { x: rowLabelX, y: plot.y + plot.height * rowIndex / rows, width: rowLabelWidth, height: plot.height / rows } })
  let scale: ResolvedHeatmapGeometry['scale']
  const rail = guide ? base.geometry.reservations[`guide:${guide.id}`] : undefined
  if (guide?.visible && rail) scale = layoutColorScale(guide, plot, rail, scene.compatibilityConfig)
  return { ...scene, plot: { ...scene.plot, categoryAxis, rowAxis }, resolvedReservations: base.resolvedReservations, geometry: { ...base.geometry, axes: { ...base.geometry.axes, row: rowRail ?? { x: plot.x, y: plot.y, width: 0, height: plot.height } }, elements: { ...base.geometry.elements, ...cells }, heatmap: { cells, scale, calendarLabels: calendarGeometry?.calendarLabels } } }
}
