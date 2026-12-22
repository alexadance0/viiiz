import { supportsDateLineInset } from '../core/chartKinds'
import type { ChartConfig, DataTable } from '../core/types'

const palette = ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#7A5A00', '#332288', '#44AA99', '#AA4499']

export function autoDesign(table: DataTable, config: ChartConfig, measures: string[], multiple: boolean, explicit: Partial<ChartConfig> = {}) {
  const { kind, xField } = config
  const lines = supportsDateLineInset(kind)
  const bars = kind === 'bar' || kind === 'horizontal-bar'
  const defaults: Partial<ChartConfig> = {}
  if ((multiple || lines || bars) && !explicit.palette && !explicit.paletteName && !explicit.color) {
    Object.assign(defaults, { palette, color: palette[0], paletteName: 'custom' })
  }
  if (!lines && !bars) return defaults
  defaults.gridColor = '#DEE2E7'
  defaults.showXTicks = false
  const count = table.rows.length
  const width = explicit.canvasWidth ?? config.canvasWidth ?? 1000
  if (lines && !config.seriesField) {
    const sparse = count <= Math.min(12, Math.floor(width / 65)) && measures.length <= 4
    defaults.seriesStyles = Object.fromEntries(measures.map(field => [field, {
      showMarker: sparse, markerSize: 8, lineWidth: measures.length > 4 ? 3 : 4,
      ...explicit.seriesStyles?.[field],
    }]))
    const direct = measures.length >= 2 && measures.length <= 4 && width >= 720
      && measures.every(field => field.length <= 18 && table.rows.every(row => row[field] != null))
      && !Object.keys(explicit).some(k => /legend|directlabel/i.test(k))
      && !Object.values(explicit.seriesStyles ?? {}).some(style => style.legendLabel || style.showLegendItem !== undefined || style.showDirectLabel !== undefined)
    if (direct) {
      defaults.showDirectLabels = true
      defaults.showLegend = false
    }
  }
  if (bars && !multiple && count <= Math.min(10, Math.floor(width / 85))) {
    defaults.showValues = true
    defaults.valueLabelHideOverlap = true
  }
  if (bars && explicit.yAxisScaleType !== 'log') {
    const values = table.rows.flatMap(row => measures.map(field => row[field])).filter((v): v is number => typeof v === 'number')
    if (values.every(v => v >= 0)) defaults.yAxisMin = 0
    else if (values.every(v => v <= 0)) defaults.yAxisMax = 0
  }
  if (table.timeProfiles?.[xField]) defaults.xAxisLabelRotate = 0
  return defaults
}
