import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import type { ChartAnnotation, ChartDecoration, DataTable } from '../../../core/types'
import { canvasObjectFrame, projectCanvasObjects, reflowCanvasObjects, remapCanvasObjects, type ObjectLayoutFrame } from './canvasObjectLayout'
import { resolveDecoration } from '../../../components/decorationGeometry'

const from: ObjectLayoutFrame = { width: 1000, height: 750, plot: { x: 100, y: 150, width: 800, height: 500 } }
const to: ObjectLayoutFrame = { width: 800, height: 1000, plot: { x: 120, y: 200, width: 600, height: 700 } }
const annotation: ChartAnnotation = { id: 'text', x: 300, y: 250, width: 160, fontFamily: 'Onest', fontSize: 18, textAlign: 'left', backgroundColor: 'transparent', borderColor: 'transparent', fragments: [{ id: 'fragment', text: 'Рост', color: '#202027', bold: false, italic: false }] }
const curve: ChartDecoration = { id: 'curve', type: 'curved-line', x: 500, y: 450, width: -160, height: -200, color: '#202027', opacity: 1, lineWidth: 2, lineType: 'solid', startAnchor: { annotationId: 'text', side: 'right' }, endAnchor: { elementKey: 'datum' }, controlPoints: { first: { x: 40, y: 0 }, second: { x: 0, y: -30 } } }
const table: DataTable = { name: 'test', columns: ['Category', 'Value'], rows: [{ Category: 'A', Value: 20 }, { Category: 'B', Value: 40 }] }

describe('canvas object layout', () => {
  it('contains legacy annotation frames inside narrow panels without changing the source', () => {
    const source = { ...createDefaultChartConfig(), annotations: [{ ...annotation, x: 10, width: 600 }] }
    const view = { ...source, canvasWidth: 300 }
    const projected = projectCanvasObjects(table, source, view, to)
    expect(projected.annotations[0]).toMatchObject({ x: 28, width: 244 })
    expect(source.annotations[0].width).toBe(600)
  })
  it('preserves plot-relative positions, sizes and both explicit curve handles', () => {
    const result = remapCanvasObjects([annotation], [curve], from, to)
    expect(result.annotations[0]).toMatchObject({ x: 270, y: 340, width: 120, fontSize: 18 })
    expect(result.decorations![0]).toMatchObject({ x: 420, y: 620, width: -120, height: -280, startAnchor: curve.startAnchor, endAnchor: curve.endAnchor, controlPoints: { first: { x: 30, y: 0 }, second: { x: 0, y: -42 } } })
    const restored = remapCanvasObjects(result.annotations, result.decorations, to, from)
    expect(restored.annotations[0]).toEqual(annotation)
    expect(restored.decorations![0]).toEqual(curve)
  })

  it('keeps annotations in the footer and reconnects text and data after remapping', () => {
    const result = remapCanvasObjects([{ ...annotation, y: 700 }], [curve], from, to)
    expect(result.annotations[0].y).toBe(950)
    const resolved = resolveDecoration(result.decorations![0], result.annotations, [{ key: 'datum', label: 'B', x: 700, y: 300 }], { text: 50 })
    expect(resolved.x).toBe(result.annotations[0].x + result.annotations[0].width + 1)
    expect(resolved.x + resolved.width).toBe(700)
    expect(resolved.y + resolved.height).toBe(300)
  })

  it('projects grid cells from the last edit without accumulating resize drift or moving legacy panels on load', () => {
    const source = { ...createDefaultChartConfig(), xField: 'Category', yField: 'Value', yFields: ['Value'], annotations: [annotation], decorations: [curve] }
    const view = { ...source, canvasWidth: 600, canvasHeight: 600 }
    expect(projectCanvasObjects(table, source, view, to).annotations).toBe(source.annotations)
    const based = { ...source, annotationLayout: from }
    const projected = projectCanvasObjects(table, based, view, to)
    expect(projected.annotations[0]).toMatchObject({ x: 270, y: 340, width: 120 })
    expect(projected.annotationLayout).toEqual(to)
    expect(projectCanvasObjects(table, based, source, from).annotations).toBe(source.annotations)
    expect(projectCanvasObjects(table, projected, source, from).annotations[0]).toEqual(annotation)
  })

  it('reflows when plot insets change and keeps complete undo snapshots intact', () => {
    const before = { ...createDefaultChartConfig(), xField: 'Category', yField: 'Value', yFields: ['Value'], annotations: [annotation], decorations: [curve] }
    const after = reflowCanvasObjects(table, before, { ...before, canvasMarginLeft: 100, headerPlotGap: 90 })
    const previous = canvasObjectFrame(table, before).plot, next = canvasObjectFrame(table, after).plot
    expect((after.annotations[0].x - next.x) / next.width).toBeCloseTo((annotation.x - previous.x) / previous.width)
    expect((after.annotations[0].y - next.y) / next.height).toBeCloseTo((annotation.y - previous.y) / previous.height)
    expect(after.decorations![0].startAnchor).toEqual(curve.startAnchor)
    expect(reflowCanvasObjects(table, after, before)).toBe(before)
    const recolored = { ...before, color: '#ff0000' }
    expect(reflowCanvasObjects(table, before, recolored)).toBe(recolored)
  })
})
