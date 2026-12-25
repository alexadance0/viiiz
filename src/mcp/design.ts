import { lineDetails, separatedEnds } from './principles'
import { supportsDateLineInset, usesHorizontalAxes } from '../core/chartKinds'
import type { ChartConfig, DataTable } from '../core/types'

const palette = ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#7A5A00', '#332288', '#44AA99', '#AA4499']

export function autoDesign(table: DataTable, config: ChartConfig, measures: string[], multiple: boolean, explicit: Partial<ChartConfig> = {}, compositionRoot=false) {
  const { kind, xField } = config
  const lines = supportsDateLineInset(kind)
  const bars = kind === 'bar' || kind === 'horizontal-bar'
  const defaults: Partial<ChartConfig> = {}
  // The measure axis remains Y in the editor even when bars are horizontal.
  const unit = explicit.numberSuffix ?? config.numberSuffix
  const prefix = explicit.numberPrefix ?? config.numberPrefix
  if (explicit.xAxisNumberPrefix || explicit.xAxisNumberSuffix) defaults.xAxisAffixScope='last'
  if ((lines || bars || kind==='scatter' || kind==='dumbbell' || kind==='butterfly' || kind==='slope' || kind.includes('area') || kind.includes('stacked-bar')) && (unit || prefix)) {
    defaults.yAxisAffixScope='last'
    // Keep the unit if there is no visible scale to explain it.
    if (explicit.showYAxisLabels!==false && (prefix || unit?.trim()!=='%')) {
      defaults.valueLabelAffixesLinked=false
      defaults.valueLabelPrefix=''
      defaults.valueLabelSuffix=unit?.trim()==='%' ? '%' : ''
    }
  }
  if (bars && explicit.valueLabelPosition==null) defaults.barValueLabelAbsorption=true
  if (lines) {
    if (!explicit.valueText?.color) defaults.valueLabelColorBySeries=true
    if (explicit.valueLabelMode==='ends' || (explicit.valueLabelEnds && explicit.valueLabelEnds!=='none')) {
      defaults.showValues=true
      defaults.valueLabelMode='ends'
    }
  }
  if ((multiple || lines || bars) && !explicit.palette && !explicit.paletteName && !explicit.color) {
    Object.assign(defaults, { palette, color: palette[0], paletteName: 'custom' })
  }
  // A flat treemap renders leaves only. The editor has independent switches
  // for groups and leaves, while MCP also accepts a shared values switch.
  if (kind==='treemap' && explicit.showValues!=null) {
    defaults.treemapShowLeafValues=explicit.showValues
    defaults.treemapShowGroupValues=explicit.showValues
  }
  if (kind==='pie'||kind==='donut') {
    // AddTwo 5 and 9. Preserve a manual key, custom labels and shared layouts.
    if(kind==='pie')defaults.pieStartAngle=0
    const compact=table.rows.length<=6 && table.rows.every(r=>String(r[xField]).length<=24)
      && (explicit.canvasWidth??config.canvasWidth??1000)>=640
    if(compact && explicit.showLegend==null && explicit.showValues!==false &&
      explicit.pieShowNames!==false && !explicit.legendItemOverrides && !explicit.elementStyles &&
      !Object.values(explicit.seriesStyles??{}).some(s=>s.legendLabel || s.showLegendItem!==undefined)){
      Object.assign(defaults,{showValues:true,pieShowNames:true,pieLabelPosition:'outside',showLegend:false})
    }else if(explicit.showLegend==null && (explicit.showValues===false||explicit.pieShowNames===false)){
      defaults.showLegend=true
    }
  }
  if ((bars||kind==='area'||kind==='stacked-area') && explicit.yAxisScaleType!=='log') {
    const values=table.rows.flatMap(row=>measures.map(field=>row[field])).filter((v):v is number=>typeof v==='number')
    if(values.every(v=>v>=0))defaults.yAxisMin=0
    else if(values.every(v=>v<=0))defaults.yAxisMax=0
  }
  if (!lines && !bars) return defaults
  defaults.gridColor = '#DEE2E7'
  defaults.showXTicks = false
  const count = table.rows.length
  const width = explicit.canvasWidth ?? config.canvasWidth ?? 1000
  if (lines && !config.seriesField) {
    const details=lineDetails(count,measures.length,width)
    defaults.seriesStyles = Object.fromEntries(measures.map(field => [field, {
      ...details,
      ...explicit.seriesStyles?.[field],
    }]))
    const direct = defaults.valueLabelMode!=='ends' && measures.length >= 2 && measures.length <= 4 && width >= 720
      && measures.every(field => field.length <= 18 && table.rows.every(row => row[field] != null))
      && !Object.keys(explicit).some(k => /legend|directlabel/i.test(k))
      && !Object.values(explicit.seriesStyles ?? {}).some(style => style.legendLabel || style.showLegendItem !== undefined || style.showDirectLabel !== undefined)
    // The composition root draws no series. Each panel tests its own endpoints.
    if (direct && (compositionRoot || separatedEnds(table,xField,measures,{...config,...explicit}))) {
      defaults.showDirectLabels = true
      defaults.showLegend = false
    }
  }
  // Horizontal values occupy one text line per category (AddTwo 24).
  const height = explicit.canvasHeight ?? config.canvasHeight ?? 600
  const labelSize = explicit.valueText?.size ?? config.valueText?.size ?? 16
  const capacity = usesHorizontalAxes({kind,barOrientation:explicit.barOrientation ?? config.barOrientation})
    ? Math.min(20, Math.floor((height-180)/(labelSize*1.6)))
    : Math.min(10, Math.floor(width/85))
  if (bars && !multiple && count <= capacity) {
    defaults.showValues = true
    defaults.valueLabelHideOverlap = true
  }
  if (table.timeProfiles?.[xField]) defaults.xAxisLabelRotate = 0
  return defaults
}
