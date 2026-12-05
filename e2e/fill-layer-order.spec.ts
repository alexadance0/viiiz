import { expect, test } from '@playwright/test'
import type { ChartConfig, ChartKind } from '../src/core/types'

const palette = ['#db5a5a', '#36a476']
const gridColor = '#1677a6'
const bandColor = '#e4a52c'
const markerFill = '#1923e3'
const styles = { Значение: { color: palette[0], showMarker: true, markerFill }, Другой: { color: palette[1], showMarker: true, markerFill } }

type Case = { kind: ChartKind; patch?: Partial<ChartConfig>; fills?: string[]; strokes?: string[]; marker?: boolean }

const families: Record<string, Case[]> = {
  areas: [
    ...(['area', 'stacked-area', 'normalized-stacked-area'] as const).map((kind) => ({ kind, patch: { seriesStyles: styles, areaFillOpacity: .7 }, strokes: palette, marker: true })),
    { kind: 'stream-graph', patch: { seriesStyles: styles } },
    ...(['range-line', 'step-range-line', 'confidence-line'] as const).map((kind) => ({ kind, patch: { intervalFillMode: 'custom' as const, intervalFillColor: bandColor }, fills: [bandColor], strokes: [palette[0]] })),
  ],
  scatter: (['scatter', 'bubble', 'connected-scatter'] as const).map((kind) => ({
    kind,
    patch: { xField: 'X', yFields: ['Значение'], seriesStyles: { Значение: { color: markerFill } }, scatterColorField: '', scatterTrendline: true, scatterTrendBand: true, scatterTrendColor: palette[0], scatterQuadrants: true, scatterXReference: 8, scatterYReference: 25, scatterQuadrantColors: [bandColor, bandColor, bandColor, bandColor] },
    fills: [bandColor, palette[0]], strokes: [palette[0]], marker: true,
  })),
  distribution: [
    ...(['kde-plot', 'violinplot', 'raincloud', 'ridgeline'] as const).map((kind) => ({ kind, patch: { distributionShowPoints: false, distributionShowMedian: false }, strokes: palette })),
    { kind: 'histogram' },
    { kind: 'boxplot' },
  ],
  columns: [
    { kind: 'bar' },
    { kind: 'stacked-bar' },
    { kind: 'marimekko' },
    { kind: 'butterfly' },
    { kind: 'waterfall', fills: [palette[1]] },
    { kind: 'dual-axis', fills: [palette[0]], patch: { dualAxis: { left: { type: 'bar', stacking: 'none', interpolation: 'linear' }, right: { type: 'line', stacking: 'none', interpolation: 'linear' }, tickAlignment: 'independent', gridSide: 'left', matchColors: false, legendSideLabels: false } }, strokes: [palette[1]] },
  ],
}

for (const [family, cases] of Object.entries(families)) {
  test(`${family}: grid and marks follow the paint order`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
    await page.goto('/editor')
    const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
    for (const { kind, patch, fills = palette, strokes = [], marker } of cases) {
      await page.evaluate(async ({ kind, patch, palette, gridColor }) => {
        await import('/src/index.css')
        await import('/src/App.css')
        const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
        renderConfig(kind, { palette, gridColor, showHorizontalGrid: true, showVerticalGrid: true, showLegend: false, showValues: false, showZeroLine: false, ...patch })
      }, { kind, patch, palette, gridColor })
      await expect(canvas).toHaveAttribute('data-render-status', 'settled')
      const order = await canvas.locator('svg').evaluate((svg, { gridColor, fills, strokes, marker, layered }) => {
        const painted = [...svg.querySelectorAll('path, rect, polygon, polyline')].filter((shape) => Number(getComputedStyle(shape).opacity) > 0)
        const indexes = (attribute: 'fill' | 'stroke', color: string) => painted.flatMap((shape, index) => {
          const style = getComputedStyle(shape)
          const opacity = attribute === 'fill' ? style.fillOpacity : style.strokeOpacity
          return shape.getAttribute(attribute)?.toLowerCase() === color && Number(opacity) > 0 ? [index] : []
        })
        const grid = indexes('stroke', gridColor)
        const visibleFills = fills.flatMap((color) => indexes('fill', color))
        const foreground = [...strokes.flatMap((color) => indexes('stroke', color)), ...(marker ? indexes('fill', marker) : [])]
        const outlineOrder = layered
          ? fills.every((color, index) => {
            const stroke = indexes('stroke', color)
            return Math.max(...indexes('fill', color)) < Math.min(...stroke)
              && (index === fills.length - 1 || Math.max(...stroke) < Math.min(...indexes('fill', fills[index + 1])))
          })
          : Math.max(...visibleFills) < Math.min(...foreground)
        return { grid: grid.length > 0, fills: fills.map((color) => indexes('fill', color).length > 0), foreground: [...strokes.map((color) => indexes('stroke', color).length > 0), ...(marker ? [indexes('fill', marker).length > 0] : [])], gridBelowFill: Math.max(...grid) < Math.min(...visibleFills), outlineOrder }
      }, { gridColor, fills, strokes, marker: marker ? markerFill : undefined, layered: ['area', 'stacked-area', 'normalized-stacked-area'].includes(kind) })
      expect(order, kind).toEqual({ grid: true, fills: fills.map(() => true), foreground: [...strokes, ...(marker ? [markerFill] : [])].map(() => true), gridBelowFill: true, outlineOrder: true })
    }
  })
}
