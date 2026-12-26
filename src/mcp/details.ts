import { z } from 'zod'
import type { ChartConfig, DataTable } from '../core/types'
import { isNativeBarKind } from '../features/chart-types/bar/compiler'
import { legacyPointElementKey } from '../features/chart-types/line/compiler'
import { rolesInput } from './roles'
import { createKinds } from './settings'

import { color, highlights, palette, styledText } from './accents'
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
const offset = z.number().min(-4096).max(4096)
const handle = z.strictObject({ x: offset, y: offset })
const connector = {
  endGap: z.number().min(0).max(100).optional().describe('Clearance before data point in px, default 7.'),
  curve: z.number().min(-2).max(2).optional().describe('Omit for axis-aligned or smooth automatic text arrows. Zero forces straight. Avoid diagonal straight leaders. Signed values override automatic handles.'),
  controls: z.strictObject({ first: handle, second: handle }).optional().describe('Cubic handles in pixels relative to start and end respectively. Positive y points down. Overrides curve.'),
  head: z.enum(['filled','open','circle','bar']).optional(),
  lineWidth: z.number().min(.5).max(12).optional(),
}
const attachment = {
  side: z.enum(['auto','left','right','top','bottom']).optional(),
  fromLine: z.number().int().min(1).max(600).optional().describe('Automatic arc from the edge of this rendered text line (1-based). Use with left/right or auto instead of at.'),
  at: z.number().min(0).max(1).optional().describe('Fraction along explicit side from left or top, e.g. 0.2 for first line.'),
}
const leader = z.strictObject({
  ...connector, ...attachment, to: z.strictObject(target), color: color.optional(),
})
export const callouts = z.array(z.strictObject({
  type: z.enum(['text','area','arrow','line','curved-line','vertical-line','horizontal-line']),
  x: coordinate.optional(), y: coordinate.optional(), x2: coordinate.optional(), y2: coordinate.optional(),
  text: z.string().trim().min(1).max(600).optional(), color: color.optional(),
  fontSize: z.number().min(8).max(100).optional(), widthPercent: coordinate.optional(),
  opacity: z.number().min(0).max(1).optional(), dashed: z.boolean().optional(),
  ...connector, ...attachment, highlights,
  align: z.enum(['left','center','right']).optional(),
  zone: z.enum(['top-left','top','top-right','left','center','right','bottom-left','bottom','bottom-right']).optional()
    .describe('Preferred plot region for automatic text only. Leave x,y unset. The layout may move it to avoid data and text.'),
  arrowColor: color.optional(),
  to: z.strictObject(target).optional().describe('Snap arrow end to data element'),
  arrows: z.array(leader).min(1).max(8).optional().describe('Text only. Instead of to, attach one or more arrows from this same text to data points. Choose opposite sides for two peaks.'),
  fitToPlot: z.boolean().optional().describe('Extend area to full plot height.'),
})).max(80).optional().describe('Replace list. Omit both x and y for automatic text placement on a single chart or inside a composition panel. Coordinates in percent of that canvas or panel from top left. Text accepts explicit newlines and highlights. With to it adds an attached arrow. Omit curve and controls for automatic connectors. Use standalone arrows only for meaningful direction. Use side and fromLine to point from a specific line. Width is a wrap limit for automatic arcs. Shapes use x,y to x2,y2. Inspect rendered result.')
export const composition = z.strictObject({
  columns: z.number().int().min(1).max(4), gap: z.number().min(0).max(120).optional(),
  sharedScaleLabels: z.enum(['all','left','bottom','outer']).optional().describe('Show common scale labels on the outer edges (default), left column, bottom row, or every panel.'),
  sharedCategoryLabels: z.boolean().optional().describe('Share identical horizontal categories at the left of each row. First panel sets order.'),
  equalCategorySpacing: z.boolean().optional(),
  sharedLegend: z.boolean().optional(), sharedValueScale: z.boolean().optional(), sharedXScale: z.boolean().optional(),
  panels: z.array(z.record(z.string(),z.unknown()).pipe(z.strictObject({
    title: z.string().min(1).max(120), kind: createKinds, roles: rolesInput,
    colors: palette, titleHighlights: highlights, subtitleHighlights: highlights, noteHighlights: highlights,
    settings: z.record(z.string(),z.unknown()).optional(), elements, callouts,
  }))).min(2).max(12).describe('Each panel requires title, kind and roles, plus optional colors (inherits root), titleHighlights, subtitleHighlights, noteHighlights, settings, elements and callouts using the same schema as the parent.'),
}).nullable().optional().describe('Small multiples on the same table. Supply normal root chart plus panels in reading order. Replace whole composition, null restores single chart.')

export function addDetails(config: ChartConfig, table: DataTable, marks: z.infer<typeof elements>, notes: z.infer<typeof callouts>, colors?: string[]) {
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
    if(note.zone && (type!=='text' || note.x!=null)) throw Error('Use zone only for text without coordinates.')
    if ((note.x == null)!==(note.y == null) || (type!=='text' && note.x==null)) throw Error('Supply x and y together')
    const x = (note.x ?? 5) * w, y = (note.y ?? 5) * h
    if (note.arrows && (type !== 'text' || to)) throw Error('Use arrows only on text, instead of to')
    if (note.highlights?.length && type !== 'text') throw Error('Highlights require a text callout')
    if (type === 'text') {
      if (!text) throw Error('Text callout requires text')
      if (x >= 100*w || note.widthPercent === 0) throw Error('Text requires positive available width')
      config.annotations.push({ id, x, y, ...(note.x==null && {name:"__auto__"}), width: Math.min(note.widthPercent ?? 22, 100-(note.x ?? 5))*w,
        fontFamily: config.valueText.fontFamily, fontSize: note.fontSize ?? 18, backgroundColor: 'transparent',
        borderColor: 'transparent', textAlign: note.align ?? 'left', html: styledText(text, note.highlights, colors), fragments: [{ id: id+'-text', text, color, bold: true, italic: false }] })
      if (!to && !note.arrows) continue
    }
    const vertical = type === 'vertical-line', horizontal = type === 'horizontal-line'
    if (!to && !note.arrows && ((!vertical && note.x2 == null) || (!horizontal && note.y2 == null && !(note.fitToPlot && type === 'area')))) throw Error('Supply shape endpoint x2,y2')
    const dx = vertical ? 0 : (note.x2 ?? 50)*w-x, dy = horizontal ? 0 : (note.y2 ?? 50)*h-y
    const area = type === 'area'
    if (area && (to || !dx || (!dy && !note.fitToPlot))) throw Error('Area requires nonzero bounds and no data target')
    const arrow = type === 'arrow' || type === 'text' || (type === 'curved-line' && !!note.head)
    config.decorations ??= []
    for (const [i, link] of (note.arrows ?? [{ to }]).entries()) {
      const { side = 'auto', at, curve, controls, head, lineWidth, endGap } = { ...note, ...link }
      if (at != null && side === 'auto') throw Error('Choose a side for at')
      const position = at == null ? undefined : side === 'left' || side === 'right'
        ? { x: side === 'left' ? 0 : 1, y: at } : { x: at, y: side === 'top' ? 0 : 1 }
      const fromLine = note.arrows?.[i].fromLine ?? note.fromLine
      if (fromLine && (type !== 'text' || at != null || controls || curve != null || side === 'top' || side === 'bottom')) throw Error('fromLine needs an automatic text arc without at, controls or curve')
      const curved = (type === 'text' && curve == null) || type === 'curved-line' || (arrow && (controls || curve))
      config.decorations.push({
        id: id+'-shape'+(i ? '-'+i : ''), type: curved ? 'curved-line' : arrow ? 'arrow' : type,
        x: area ? Math.min(x,x+dx) : x, y: area ? Math.min(y,y+dy) : y,
        width: area ? Math.abs(dx) : dx, height: area ? Math.abs(dy) : dy,
        color: type === 'text' ? note.arrows?.[i].color ?? note.arrowColor ?? '#737780' : color,
        opacity: note.opacity ?? (area ? .2 : 1), lineWidth: lineWidth ?? (area ? 0 : arrow ? 1.5 : 2),
        lineType: note.dashed ? 'dashed' : 'solid',
        ...(area && { fitToPlot: note.fitToPlot }),
        ...(curved && { curvature: curve, controlPoints: controls }),
        ...(arrow && { arrowPlacement: 'end', endArrow: true, arrowHead: head, endGap: link.to ? endGap ?? 7 : undefined }),
        ...(type === 'text' && { startAnchor: { annotationId: id, side, position } }),
        ...(link.to && { endAnchor: { elementKey: key(link.to) } }),
      })
    }
  }
}
