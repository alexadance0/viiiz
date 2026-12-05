import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../entities/chart/model/defaultChartConfig'
import { layoutScatterValueLabels, type ScatterLabelPoint } from './scatterValueLabels'

const style = createDefaultChartConfig().valueText
const plot = { x: 0, y: 0, width: 300, height: 200 }
const point = (id: string, x: number, y: number, patch: Partial<ScatterLabelPoint> = {}): ScatterLabelPoint => ({ id, x, y, radius: 5, text: id, style, visible: true, position: 'auto', forced: false, ...patch })

describe('scatter value labels', () => {
  it('places close labels on different sides and keeps an edge label inside', () => {
    const result = layoutScatterValueLabels([point('First label', 150, 100), point('Second label', 151, 100), point('Edge label', 298, 50)], plot)
    expect(result.get('First label')?.visible).toBe(true)
    expect(result.get('Second label')?.visible).toBe(true)
    expect(result.get('First label')?.position).not.toBe(result.get('Second label')?.position)
    expect(result.get('Edge label')).toMatchObject({ position: 'left', visible: true })
  })
  it('respects manual placement and gives explicitly enabled labels priority', () => {
    const result = layoutScatterValueLabels([point('automatic label', 150, 100), point('chosen label', 150, 100, { forced: true, position: 'top' })], plot)
    expect(result.get('chosen label')).toMatchObject({ position: 'top', visible: true })
    expect(result.get('automatic label')?.position).not.toBe('top')
  })
  it('shortens labels wider than the entire plot and keeps the original point out of the result when offscreen', () => {
    const text = 'Extremely long label '.repeat(30)
    const result = layoutScatterValueLabels([point('long', 10, 100, { text }), point('offscreen', -20, 100)], plot)
    expect(result.get('long')?.text).toMatch(/…$/)
    expect(result.get('long')?.text.length).toBeLessThan(text.length)
    expect(result.has('offscreen')).toBe(false)
  })
})
