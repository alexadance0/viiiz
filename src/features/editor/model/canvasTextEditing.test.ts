import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { canvasAxisConfig, canvasTextKey, mergeCanvasTextChanges, canvasTextStyle, canvasTextValue, updateCanvasText, type CanvasTextTarget } from './canvasTextEditing'
import type { ChartConfig } from '../../../core/types'

const target = (section: CanvasTextTarget['section'], extra: Partial<CanvasTextTarget> = {}): CanvasTextTarget => ({ section, x: 20, y: 30, ...extra })

describe('shared canvas text editing', () => {
  it('styles one tick, inherits later axis changes without changing its numeric value', () => {
    const config = createDefaultChartConfig(), item = target('y-axis-labels', { tick: { key: '50', text: '50' } })
    const edit = canvasTextStyle(config, item)
    const bold = edit.update({ ...edit.style, weight: 700 })
    expect(bold.yAxisLabelText).toBe(config.yAxisLabelText)
    expect(bold.canvasTextOverrides?.[canvasTextKey(item)!]?.style).toEqual({ weight: 700 })
    const resized = canvasTextStyle(bold, item, 'group').update({ ...edit.style, size: 25 })
    expect(canvasTextStyle(resized, item).style).toMatchObject({ size: 25, weight: 700 })
    expect(canvasTextStyle(resized, target('y-axis-labels', { tick: { key: '25', text: '25' } })).style.weight).toBe(edit.style.weight)
    expect(updateCanvasText(resized, item, 'Порог')).toBe(resized)
    expect(canvasTextValue(resized, item)).toBe('50')
  })
  it('separates a category and legend item from their neighbours after renaming', () => {
    for (const item of [target('x-axis-labels', { category: { axis: 'x', key: '0:Alpha', text: 'Alpha' } }), target('legend', { legend: { name: 'Revenue', text: 'Revenue' } })]) {
      const config = createDefaultChartConfig(), edit = canvasTextStyle(config, item)
      const next = updateCanvasText(edit.update({ ...edit.style, italic: true }), item, 'Новое имя')
      expect(canvasTextStyle(next, item).style.italic).toBe(true)
      expect(canvasTextStyle(next, item, 'group').style.italic).toBe(config.legendText.italic)
      expect(canvasTextValue(next, item)).toBe('Новое имя')
    }
  })
  it.each(['bar', 'horizontal-bar', 'line', 'scatter', 'heatmap', 'boxplot', 'slope', 'pie', 'waffle', 'treemap'] as const)('%s renames a legend without renaming source rows or changing their styles', (kind) => {
    const config: ChartConfig = { ...createDefaultChartConfig(), kind, seriesStyles: { Revenue: { color: '#123456' } } }
    const item = target('legend', { legend: { name: 'Revenue', text: 'Revenue' } })
    const next = updateCanvasText(config, item, 'Продажи')
    expect(next.seriesStyles.Revenue).toEqual({ color: '#123456', legendLabel: 'Продажи' })
    expect(canvasTextValue(next, item)).toBe('Продажи')
    expect(config.seriesStyles.Revenue.legendLabel).toBeUndefined()
  })
  it('does not save inherited grid scales, dimensions or fonts while changing text', () => {
    const stored = createDefaultChartConfig()
    const preview = { ...stored, yAxisMin: 100, canvasWidth: 420, showYAxisLabels: false, customFonts: [{ name: 'Inherited', dataUrl: 'data:font/woff2;base64,abc' }] }
    const next = { ...preview, categoryLabelOverrides: { x: { Alpha: 'Альфа' } } }
    const merged = mergeCanvasTextChanges(preview, next, stored)
    expect(merged.yAxisMin).toBe(stored.yAxisMin)
    expect(merged.canvasWidth).toBe(stored.canvasWidth)
    expect(merged.customFonts).toBe(stored.customFonts)
    expect(merged.showYAxisLabels).toBe(stored.showYAxisLabels)
    expect(merged.categoryLabelOverrides?.x?.Alpha).toBe('Альфа')
  })
  it('keeps category text overrides separate from axis appearance', () => {
    const config = createDefaultChartConfig(), item = target('x-axis-labels', { category: { axis: 'x', key: 'string:Alpha', text: 'Alpha' } })
    const next = updateCanvasText(config, item, 'Альфа')
    expect(next.categoryLabelOverrides?.x?.['string:Alpha']).toBe('Альфа')
    expect(next.xAxisLabelText).toEqual(config.xAxisLabelText)
  })
  it('maps physical horizontal-bar label events to logical axis styles', () => {
    const config: ChartConfig = { ...createDefaultChartConfig(), kind: 'horizontal-bar' }
    const edit = canvasTextStyle(config, target('y-axis-labels'))
    expect(edit.update({ ...edit.style, size: 25 }).xAxisLabelText?.size).toBe(25)
    expect(edit.update({ ...edit.style, size: 25 }).yAxisLabelText?.size).not.toBe(25)
  })
  it('keeps distribution label appearance on physical axes', () => {
    const config: ChartConfig = { ...createDefaultChartConfig(), kind: 'boxplot', distributionOrientation: 'horizontal' }
    const edit = canvasTextStyle(config, target('y-axis-labels'))
    expect(edit.update({ ...edit.style, size: 26 }).yAxisLabelText?.size).toBe(26)
  })
  it('edits right-axis numbers and title without touching the left scale or shared X', () => {
    const config: ChartConfig = { ...createDefaultChartConfig(), kind: 'dual-axis' }
    const right = canvasAxisConfig(config, 'right-y-axis-labels')
    const next = right.update({ ...right.config, numberSuffix: ' %' })
    expect(next.dualAxis?.right.axis?.numberSuffix).toBe(' %')
    expect(next.dualAxis?.left.axis?.numberSuffix).toBeUndefined()
    expect(next.xAxisNumberSuffix).toBe(config.xAxisNumberSuffix)
    const renamed = updateCanvasText(next, target('right-y-axis-title'), 'Маржа')
    expect(renamed.dualAxis?.right.axis?.yAxisTitle).toBe('Маржа')
    expect(renamed.yAxisTitle).toBe(config.yAxisTitle)
  })
  it('uses item overrides for grouped legends and keeps direct label styles local', () => {
    const config = createDefaultChartConfig(), group = target('legend', { legend: { name: 'Other', text: 'Другие', itemId: 'seasonal:others' } })
    expect(updateCanvasText(config, group, 'Остальные').legendItemOverrides?.['seasonal:others']?.label).toBe('Остальные')
    const edit = canvasTextStyle(config, target('legend', { legend: { name: 'Revenue', text: 'Продажи', direct: true } }))
    const next = edit.update({ ...edit.style, size: 27 })
    expect(next.seriesStyles.Revenue.directLabelText?.size).toBe(27)
    expect(next.legendText).toBe(config.legendText)
  })
})
