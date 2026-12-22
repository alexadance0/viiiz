import { z } from 'zod'
import type { ChartConfig, DataTable } from '../core/types'
import { isNativeBarKind } from '../features/chart-types/bar/compiler'
import { legacyPointElementKey } from '../features/chart-types/line/compiler'
import { rolesInput } from './roles'
import { createKinds } from './settings'

const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const target = {
  row: z.number().int().min(1).max(1000).describe('One-based table row before sorting'),
  series: z.string().optional().describe('Y column name when multiple measures'),
}
export const elements = z.array(z.strictObject({
  ...target, color: color.optional(), showLabel: z.boolean().optional(), label: z.string().max(200).optional(),
  labelColor: color.optional(), showMarker: z.boolean().optional(), markerSize: z.number().min(1).max(80).optional(),
  markerShape: z.enum(['circle','diamond','triangle','rect','roundRect']).optional(),
})).max(500).optional().describe('Individual bars or points on line, scatter and bubble charts. Replace list, [] clears. Set settings.showValues=false to label only selected rows.')
const coordinate = z.number().min(0).max(100)
export const callouts = z.array(z.strictObject({
  type: z.enum(['text','area','arrow','line','curved-line','vertical-line','horizontal-line']),
  x: coordinate.optional(), y: coordinate.optional(), x2: coordinate.optional(), y2: coordinate.optional(),
  text: z.string().trim().min(1).max(600).optional(), color: color.optional(),
  fontSize: z.number().min(8).max(100).optional(), widthPercent: coordinate.optional(),
  opacity: z.number().min(0).max(1).optional(), dashed: z.boolean().optional(),
  to: z.strictObject(target).optional().describe('Snap arrow end to data element'),
})).max(80).optional().describe('Replace list. Omit both x and y for automatic text placement on single charts. Coordinates in percent of full canvas from top left. Text with to adds an attached arrow. Shapes use x,y to x2,y2. Inspect rendered result.')
export const composition = z.strictObject({
  columns: z.number().int().min(1).max(4), gap: z.number().min(0).max(120).optional(),
  sharedLegend: z.boolean().optional(), sharedValueScale: z.boolean().optional(), sharedXScale: z.boolean().optional(),
  panels: z.array(z.strictObject({
    title: z.string().min(1).max(120), kind: createKinds, roles: rolesInput,
    settings: z.record(z.string(),z.unknown()).optional(), elements, callouts,
  })).min(2).max(12),
}).nullable().optional().describe('Small multiples on the same table. Supply normal root chart plus panels in reading order. Replace whole composition, null restores single chart.')

export function addDetails(config: ChartConfig, table: DataTable, marks: z.infer<typeof elements>, notes: z.infer<typeof callouts>) {
  const bars = isNativeBarKind(config.kind)
  function key({ row, series }: { row: number; series?: string }) {
    if (!bars && !['line','spline','step-line','scatter','bubble','connected-scatter'].includes(config.kind)) throw Error('Unsupported element target for ' + config.kind)
    const record = table.rows[row - 1]
    const field = series ?? (config.yFields.length === 1 ? config.yFields[0] : undefined)
    if (!field || !config.yFields.includes(field) || record?.[field] == null || record[config.xField] == null) throw Error('Check element row and Y column at row ' + row)
    const group = config.seriesField || config.scatterColorField
    const name = group ? (config.yFields.length > 1 ? field + ' · ' : '') + String(record[group] ?? 'Без категории') : field
    if (config.kind !== 'connected-scatter' && table.rows.some(other => other !== record && (!group || record[group] === other[group]) && String(other[config.xField]) === String(record[config.xField]) && other[field] != null)) throw Error('Ambiguous element: repeated X within series at row ' + row)
    return legacyPointElementKey(name, config.kind === 'connected-scatter' ? 'row:' + (row - 1) : record[config.xField])
  }
  for (const mark of marks ?? []) {
    const id = key(mark)
    const { color, labelColor, label, showLabel, markerShape, markerSize, showMarker } = mark
    const previous = config.elementStyles[id]
    config.elementStyles[id] = {
      ...previous,
      ...(color && (bars ? { color } : { markerFill: color, markerBorder: color })),
      ...(!bars && { markerShape, markerSize, showMarker: showMarker ?? (color || markerShape || markerSize ? true : previous?.showMarker) }),
      ...(label !== undefined && { label }), showLabel: showLabel ?? (label !== undefined ? true : previous?.showLabel),
      ...(labelColor && { labelAutoContrast: false, valueText: { ...config.valueText, ...previous?.valueText, color: labelColor } }),
    }
  }
  const w = (config.canvasWidth ?? 1000) / 100
  const h = (config.canvasHeight ?? 563) / 100
  for (const [index, note] of (notes ?? []).entries()) {
    const id = 'mcp-note-' + index
    const { type, text, to, color = '#343943' } = note
    if ((note.x == null)!==(note.y == null) || (type!=='text' && note.x==null)) throw Error('Supply x and y together')
    const x = (note.x ?? 5) * w, y = (note.y ?? 5) * h
    if (type === 'text') {
      if (!text) throw Error('Text callout requires text')
      config.annotations.push({ id, x, y, ...(note.x==null && {name:"__auto__"}), width: Math.min(note.widthPercent ?? 22, 100-(note.x ?? 5))*w,
        fontFamily: config.valueText.fontFamily, fontSize: note.fontSize ?? 18, backgroundColor: 'transparent',
        borderColor: 'transparent', textAlign: 'left', fragments: [{ id: id+'-text', text, color, bold: true, italic: false }] })
      if (!to) continue
    }
    const vertical = type === 'vertical-line', horizontal = type === 'horizontal-line'
    if (!to && ((!vertical && note.x2 == null) || (!horizontal && note.y2 == null))) throw Error('Supply shape endpoint x2,y2')
    const arrow = type === 'arrow' || type === 'text'
    const dx = vertical ? 0 : (note.x2 ?? 50)*w-x, dy = horizontal ? 0 : (note.y2 ?? 50)*h-y
    config.decorations ??= []
    config.decorations.push({ id: id+'-shape', type: arrow ? 'arrow' : type,
      x: type === 'area' ? Math.min(x,x+dx) : x, y: type === 'area' ? Math.min(y,y+dy) : y,
      width: type === 'area' ? Math.abs(dx) : dx, height: type === 'area' ? Math.abs(dy) : dy,
      color, opacity: note.opacity ?? (type === 'area' ? .12 : 1), lineWidth: 2, lineType: note.dashed ? 'dashed' : 'solid',
      ...(arrow && { arrowPlacement: 'end', endArrow: true }), ...(type === 'text' && { startAnchor: { annotationId: id, side: 'auto' } }),
      ...(to && { endAnchor: { elementKey: key(to) } }),
    })
  }
}
