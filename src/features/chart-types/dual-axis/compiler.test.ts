import { describe, expect, it } from 'vitest'
import { getChartPlugin } from '../../../core/chartRegistry'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { nativeMarkSelections } from '../../../entities/chart/model/sceneVisitors'
import { planDualAxisLegend } from './legend'
import { resolveDualAxisScene } from './layout'
import { compileDualAxisScene } from './compiler'
import { dualAxisSettings, swapDualAxes } from './config'
import { renderScene } from '../../chart-renderer/echarts/renderScene'
import { resolveMultiplesPanels } from '../../editor/model/multiples'
import { applyTemplate, createTemplate } from '../../chart-templates/templates'
import { applyChartTextStyle } from '../../../core/chartTextStyle'
import { parseProject, serializeProject } from '../../projects/project'
import type { ChartConfig, DataTable } from '../../../core/types'
import { splineValueDomain } from '../line/splineScale'

const table: DataTable = { name: 'Продажи', columns: ['Месяц', 'Выручка', 'Маржа', 'План'], rows: [{ Месяц: 'Январь', Выручка: 100000, Маржа: 15, План: 200000 }, { Месяц: 'Февраль', Выручка: 150000, Маржа: 22, План: null }, { Месяц: 'Март', Выручка: -20000, Маржа: 18, План: 100000 }] }
const base: ChartConfig = { ...createDefaultChartConfig(), kind: 'dual-axis', xField: 'Месяц', yField: 'Выручка', yFields: ['Выручка', 'Маржа'], seriesField: '', title: 'Продажи и маржа', aggregation: 'none' }
const config = (patch: Partial<ChartConfig> = {}): ChartConfig => ({ ...base, ...patch })

describe('dual axes', () => {
  it('applies separate value label styles and visibility on both axes', () => {
    const scene = compileDualAxisScene(table, config({ showValues: true, valueLabelMode: 'all', valueLabelColorBySeries: true, seriesStyles: { Выручка: { color: '#123456', valueText: { size: 23 }, barValueLabelAbsorption: true }, Маржа: { color: '#654321', showValueLabels: false } } }))
    const [bar, line] = scene.plot.layers
    if (bar.plot.kind !== 'bar' || line.plot.kind !== 'line') throw new Error('Expected bar and line layers')
    expect(bar.plot.series[0].marks[0].label).toMatchObject({ visible: true, style: { color: '#123456', size: 23 } })
    expect(line.plot.series[0].points.every((point) => !point.label.visible)).toBe(true)
    const option = renderScene(scene) as { series: Array<{ name: string; yAxisIndex?: number }> }
    expect(option.series.find((item) => item.name === '__bar-value-labels:Выручка')).toMatchObject({ yAxisIndex: 0 })
  })
  it('retains date segments crossing the selected period without counting out-of-range bars', () => {
    const dated: DataTable = { name: 'dates', columns: ['Месяц', 'Выручка', 'Маржа'], rows: [1000, 10, 20, 2000].map((value, index) => ({ Месяц: new Date(2020 + index, 0, 1), Выручка: value, Маржа: value })) }
    const scene = compileDualAxisScene(dated, config({ xAxisMin: '2021-01-01', xAxisMax: '2022-01-01' }))
    expect(scene.plot.categories).toHaveLength(4)
    expect(scene.plot.layers.every((layer) => layer.plot.valueDomain.max < 100)).toBe(true)
    const line = scene.plot.layers.find((layer) => layer.plot.kind === 'line')!
    if (line.plot.kind !== 'line') throw new Error('Expected line layer')
    expect(line.plot.series[0].points).toHaveLength(4)
    const resolved = resolveDualAxisScene(scene)
    expect(resolved.plot.categoryAxis.pointInset).toBeGreaterThan(0)
    const option = renderScene(resolved) as { series: Array<{ type: string; barWidth?: number }> }
    const bars = option.series.find((series) => series.type === 'bar')!
    expect(bars.barWidth).toBeGreaterThan(resolved.geometry.plot.width * .2)
  })
  it('uses the final shared plot geometry when scaling a spline at date boundaries', () => {
    const dated: DataTable = { name: 'dates', columns: ['Месяц', 'Выручка', 'Маржа'], rows: [100, 0, 80, 5].map((value, index) => ({ Месяц: new Date(2020 + index, 0, 1), Выручка: 20, Маржа: value })) }
    const settings = dualAxisSettings(base)
    const source = config({ xAxisMin: '2021-04-01', xAxisMax: '2021-07-01', dualAxis: { ...settings, right: { ...settings.right, interpolation: 'spline' } } })
    const layer = resolveDualAxisScene(compileDualAxisScene(dated, source)).plot.layers[1]
    if (layer.plot.kind !== 'line') throw new Error('Expected line layer')
    const domain = splineValueDomain(layer as Parameters<typeof splineValueDomain>[0])!
    expect(layer.plot.valueDomain.min).toBeLessThanOrEqual(domain.min)
    expect(layer.plot.valueDomain.max).toBeGreaterThanOrEqual(domain.max)
  })
  it('groups the default legend by axis and migrates direct labels to a standard legend', () => {
    const scene = compileDualAxisScene(table, config({ showLegend: false, showDirectLabels: true }))
    expect(scene.compatibilityConfig.showDirectLabels).toBe(false)
    const option = renderScene(scene) as { legend: Array<{ data: Array<{ name: string }>; right?: number; left?: number }>; graphic: Array<{ id?: string; style?: { text?: string } }> }
    expect(option.legend).toHaveLength(2)
    expect(option.legend[0].data.map((item) => item.name)).toEqual(['Выручка'])
    expect(option.legend[1].data.map((item) => item.name)).toEqual(['Маржа'])
    expect(option.legend[0].left).toBeDefined()
    expect(option.legend[1].right).toBeDefined()
    expect(option.graphic.filter((item) => item.id?.startsWith('dual-axis-legend-heading')).map((item) => item.style?.text)).toEqual(['Левая:', 'Правая:'])
    expect(getChartPlugin('dual-axis').settings.features.directLabels).toBe(false)
    const hiddenLeft = renderScene(compileDualAxisScene(table, config({ showLegend: true, seriesStyles: { Выручка: { showLegendItem: false } } }))) as { legend: Array<{ show: boolean }> }
    expect(hiddenLeft.legend.map((group) => group.show)).toEqual([false, true])
    const narrow = planDualAxisLegend(scene, 180), wide = planDualAxisLegend(scene, 1000)
    expect(narrow.height).toBeGreaterThanOrEqual(wide.height)
  })
  it('places horizontal titles in their own rail and keeps vertical titles available', () => {
    const source = config({ showYAxisTitle: true, dualAxis: { ...dualAxisSettings(base), left: { ...dualAxisSettings(base).left, axis: { yAxisTitle: 'Выручка, рубли' } }, right: { ...dualAxisSettings(base).right, axis: { yAxisTitle: 'Маржа, проценты' } } } })
    const resolved = resolveDualAxisScene(compileDualAxisScene(table, source))
    const option = renderScene(resolved) as { graphic: Array<{ id: string; rotation?: number; y: number; style: { text: string; align: string } }> }
    const titles = option.graphic.filter((item) => item.id.startsWith('chart-y-axis-title:'))
    expect(titles).toHaveLength(2)
    expect(titles.every((title) => title.rotation === 0 && title.y < resolved.geometry.plot.y)).toBe(true)
    expect(titles.map((title) => title.style.align)).toEqual(['left', 'right'])
    expect(resolved.geometry.reservations['axis:value-titles']).toBeDefined()
    const vertical = resolveDualAxisScene(compileDualAxisScene(table, { ...source, dualAxis: { ...source.dualAxis!, axisTitlePosition: 'side' } }))
    expect(vertical.geometry.reservations['axis:value-titles']).toBeUndefined()
    expect(vertical.geometry.axes.value.width).toBeGreaterThan(resolved.geometry.axes.value.width)
  })
  it('keeps ordinary lines and edited segments above opaque areas on either side', () => {
    const settings = dualAxisSettings(base)
    for (const areaSide of ['left', 'right'] as const) {
      const source = config({ areaFillOpacity: 1, dualAxis: { ...settings, left: { ...settings.left, type: areaSide === 'left' ? 'area' : 'line' }, right: { ...settings.right, type: areaSide === 'right' ? 'area' : 'line' } } })
      const lineName = areaSide === 'left' ? 'Маржа' : 'Выручка'
      const point = nativeMarkSelections(compileDualAxisScene(table, source)).find((mark) => mark.seriesName === lineName && mark.displayCategory === 'Февраль')!
      const option = renderScene(compileDualAxisScene(table, { ...source, elementStyles: { [point.legacyKey]: { lineWidth: 5 } } })) as { series: Array<{ name: string; z: number; segmentOf?: string; interactionLayer?: string }> }
      const area = option.series.find((series) => series.name === (areaSide === 'left' ? 'Выручка' : 'Маржа'))!
      expect(option.series.filter((series) => series.name === lineName && !series.interactionLayer).every((series) => series.z > area.z)).toBe(true)
      const scene = compileDualAxisScene(table, { ...source, elementStyles: { [point.legacyKey]: { lineWidth: 5 } } })
      const layer = scene.plot.layers.find((layer) => layer.plot.kind === 'line')!
      if (layer.plot.kind === 'line') expect(layer.plot.series[0].segments).toHaveLength(2)
    }
  })
  it('sorts both layers by the bar values without mixing the units of the line', () => {
    const changed: DataTable = { ...table, rows: table.rows.map((row, index) => ({ ...row, Маржа: [10000000, 1, 99999999][index] })) }
    const scene = compileDualAxisScene(changed, config({ barCategorySort: 'value-desc' }))
    expect(scene.plot.layers[0].plot.categories.map((category) => category.value)).toEqual(['Февраль', 'Январь', 'Март'])
    expect(scene.plot.layers[0].plot.categories).toEqual(scene.plot.layers[1].plot.categories)
  })
  it('supports logarithmic line scales and validates nonpositive values and aligned ticks', () => {
    const settings = dualAxisSettings(base)
    const source = config({ dualAxis: { ...settings, right: { ...settings.right, axis: { yAxisScaleType: 'log' } } } })
    const plugin = getChartPlugin('dual-axis')
    expect(plugin.validate(table, source).ok).toBe(true)
    const option = renderScene(compileDualAxisScene(table, source)) as { yAxis: Array<{ type: string }> }
    expect(option.yAxis.map((axis) => axis.type)).toEqual(['value', 'log'])
    expect(plugin.validate({ ...table, rows: [{ ...table.rows[0], Маржа: 0 }] }, source).ok).toBe(false)
    expect(plugin.validate(table, { ...source, dualAxis: { ...source.dualAxis!, tickAlignment: 'aligned' } }).ok).toBe(false)
  })
  it('forces ticks on both independent scales and suppresses horizontal grid even with contrary saved preferences', () => {
    const settings = dualAxisSettings(base)
    const source = config({ showHorizontalGrid: true, showYTicks: false, tickLength: 0, dualAxis: { ...settings, left: { ...settings.left, axis: { showYTicks: false } }, right: { ...settings.right, axis: { showYTicks: false } } } })
    const option = renderScene(compileDualAxisScene(table, source)) as { yAxis: Array<{ axisTick: { show: boolean; length: number }; splitLine: { show: boolean } }> }
    expect(option.yAxis.every((axis) => axis.axisTick.show && axis.axisTick.length > 0 && !axis.splitLine.show)).toBe(true)
    const aligned = renderScene(compileDualAxisScene(table, { ...source, dualAxis: { ...source.dualAxis!, tickAlignment: 'aligned' } })) as typeof option
    expect(aligned.yAxis.map((axis) => axis.splitLine.show)).toEqual([true, false])
    expect(aligned.yAxis.map((axis) => axis.axisTick.show)).toEqual([false, false])
  })
  it('compiles existing marks with separate domains and stable colors and IDs', () => {
    const scene = compileDualAxisScene(table, base)
    expect(scene.document.chart.family).toBe('dual-axis')
    expect(scene.plot.layers.map((layer) => layer.plot.kind)).toEqual(['bar', 'line'])
    expect(scene.plot.layers[0].plot.valueDomain.max).toBeGreaterThan(100000)
    expect(scene.plot.layers[1].plot.valueDomain.max).toBeLessThan(30)
    const changed = compileDualAxisScene(table, swapDualAxes(base, base.yFields))
    expect(nativeMarkSelections(changed)).toEqual(expect.arrayContaining(nativeMarkSelections(scene)))
  })
  it('uses each scale format in values and labels, and retains element overrides', () => {
    const settings = dualAxisSettings(base)
    const source = config({ showValues: true, dualAxis: { ...settings, left: { ...settings.left, axis: { numberSuffix: ' ₽' } }, right: { ...settings.right, axis: { numberSuffix: '%' } } } })
    const scene = compileDualAxisScene(table, source)
    const values = nativeMarkSelections(scene)
    expect(values.find((mark) => mark.seriesName === 'Выручка')?.displayValue).toBe('100 000 ₽')
    expect(values.find((mark) => mark.seriesName === 'Маржа')?.displayValue).toBe('15%')
    const key = values[0].legacyKey
    expect(nativeMarkSelections(compileDualAxisScene(table, { ...source, elementStyles: { [key]: { color: '#ff0000', label: 'Факт' } } }))[0].color).toBe('#ff0000')
  })
  it('groups tooltip rows by axis and keeps separate value formats', () => {
    const settings = dualAxisSettings(base)
    const source = config({ dualAxis: {
      ...settings,
      left: { ...settings.left, axis: { numberSuffix: ' ₽' } },
      right: { ...settings.right, axis: { numberSuffix: '%' } },
    } })
    const { tooltip } = renderScene(compileDualAxisScene(table, source)) as { tooltip: { formatter(input: unknown): string } }
    const html = tooltip.formatter([
      { seriesName: 'Маржа', dataIndex: 0, value: 15 },
      { seriesName: 'Выручка', dataIndex: 0, value: 100000 },
    ])
    expect(html).toMatch(/Январь.*Левая шкала.*Выручка.*100.*000 ₽.*Правая шкала.*Маржа.*15%/)
    expect(tooltip.formatter([{ seriesName: 'Маржа', value: 15 }])).not.toContain('Левая шкала')
  })
  it('shares one frame and assigns all rendering and hit layers to the right scale', () => {
    const scene = resolveDualAxisScene(compileDualAxisScene(table, config({ showDirectLabels: true })))
    expect(scene.plot.layers[0].geometry.plot).toEqual(scene.plot.layers[1].geometry.plot)
    expect(scene.geometry.axes.value.x).toBeLessThan(scene.geometry.plot.x)
    expect(scene.geometry.axes.rightValue.x).toBeGreaterThanOrEqual(scene.geometry.plot.x + scene.geometry.plot.width)
    const option = renderScene(scene) as { xAxis: { boundaryGap: boolean }; yAxis: unknown[]; series: Array<{ name: string; yAxisIndex: number }> }
    expect(option.xAxis.boundaryGap).toBe(true)
    expect(option.yAxis).toHaveLength(2)
    expect(option.series.find((series) => series.name === 'Маржа')?.yAxisIndex).toBe(1)
    expect(option.series.find((series) => series.name === '__hit__:Маржа')?.yAxisIndex).toBe(1)
  })
  it('normalizes within one side while keeping the other in original units', () => {
    const settings = dualAxisSettings(base)
    const source = config({ yFields: ['Выручка', 'План', 'Маржа'], seriesStyles: { План: { dualAxisSide: 'left' }, Маржа: { dualAxisSide: 'right' } }, dualAxis: { ...settings, left: { ...settings.left, stacking: 'normalized', axis: { yAxisMax: 160, yAxisStep: 40 } }, right: { ...settings.right, axis: { yAxisMax: 35 } } } })
    const scene = compileDualAxisScene(table, source)
    expect(scene.plot.layers[0].plot.valueDomain).toEqual({ min: -100, max: 100, step: 20 })
    expect(scene.plot.layers[1].plot.valueDomain.max).toBe(35)
    const positiveTable = { ...table, rows: table.rows.slice(0, 2) }
    expect(compileDualAxisScene(positiveTable, source).plot.layers[0].plot.valueDomain).toEqual({ min: 0, max: 100, step: 20 })
    const values = nativeMarkSelections(scene)
    expect(values.find((mark) => mark.seriesName === 'Выручка')?.value).toBeCloseTo(100 / 3)
    expect(values.find((mark) => mark.seriesName === 'Маржа')?.value).toBe(15)
    expect(values.find((mark) => mark.seriesName === 'План' && mark.displayCategory === 'Февраль')?.value).toBeNull()
  })
  it('includes zero for bars and areas despite a positive manual minimum', () => {
    const settings = dualAxisSettings(base)
    for (const type of ['bar', 'area'] as const) {
      const scene = compileDualAxisScene(table, config({ dualAxis: { ...settings, left: { ...settings.left, type, axis: { yAxisMin: 5000 } } } }))
      expect(scene.plot.layers[0].plot.valueDomain.min).toBe(0)
    }
  })
  it('aligns divisions without changing explicitly configured bounds', () => {
    const settings = dualAxisSettings(base)
    const scene = compileDualAxisScene(table, config({ dualAxis: { ...settings, tickAlignment: 'aligned', left: { ...settings.left, axis: { yAxisMin: -30000, yAxisMax: 170000 } }, right: { ...settings.right, axis: { yAxisMin: 11, yAxisMax: 29 } } } }))
    const [left, right] = scene.plot.layers.map((layer) => layer.plot.valueDomain)
    expect([left.min, left.max, right.min, right.max]).toEqual([-30000, 170000, 11, 29])
    expect((left.max - left.min) / left.step).toBeCloseTo((right.max - right.min) / right.step)
  })
  it('validates missing sides, incompatible presentations and invalid ranges', () => {
    const plugin = getChartPlugin('dual-axis'), settings = dualAxisSettings(base)
    expect(plugin.validate(table, base).ok).toBe(true)
    expect(plugin.validate(table, config({ yFields: ['Выручка'] })).ok).toBe(false)
    expect(plugin.validate(table, config({ dualAxis: { ...settings, right: { ...settings.right, type: 'area' } } })).ok).toBe(false)
    expect(plugin.validate(table, config({ dualAxis: { ...settings, right: { ...settings.right, axis: { yAxisMin: 30, yAxisMax: 10 } } } })).ok).toBe(false)
  })
  it('shares left and right ranges independently across a composition', () => {
    const settings = dualAxisSettings(base)
    const first = config({ dualAxis: { ...settings, left: { ...settings.left, axis: { yAxisMax: 999999 } }, right: { ...settings.right, axis: { numberSuffix: '%' } } } })
    const second = { ...first, yField: 'План', yFields: ['План', 'Маржа'] }
    const configs = resolveMultiplesPanels(table, { columns: 2, rows: 1, gap: 20, sharedValueScale: true, panels: [{ id: 'a', config: first }, { id: 'b', config: second }] }, 700, 550)
    expect(configs[0]?.dualAxis?.left.axis?.yAxisMax).toBe(configs[1]?.dualAxis?.left.axis?.yAxisMax)
    expect(configs[0]?.dualAxis?.left.axis?.yAxisMax).toBeLessThan(999999)
    expect(configs[0]?.dualAxis?.right.axis?.yAxisMax).toBe(configs[1]?.dualAxis?.right.axis?.yAxisMax)
    expect(configs[0]?.dualAxis?.right.axis?.yAxisMax).toBeLessThan(30)
  })
  it('reuses templates without transferring units, ranges or series assignments', () => {
    const settings = dualAxisSettings(base)
    const source = config({ dualAxis: { ...settings, left: { ...settings.left, type: 'area', axis: { yAxisTitle: 'Private', yAxisMax: 999, numberSuffix: ' USD', numberFactor: 100, yAxisLabelText: { ...base.axisLabelText, size: 30 } } } }, seriesStyles: { Маржа: { dualAxisSide: 'left', lineWidth: 5 } } })
    const template = createTemplate(source, 'Две шкалы', false, ['Маржа'])
    expect(JSON.stringify(template)).not.toContain('Private')
    expect(JSON.stringify(template)).not.toContain('numberFactor')
    const target = config({ dualAxis: { ...settings, left: { ...settings.left, axis: { yAxisMax: 200000, numberSuffix: ' ₽' } } }, seriesStyles: { Маржа: { dualAxisSide: 'right' } } })
    const applied = applyTemplate(target, template, ['Маржа'])
    expect(applied.dualAxis?.left).toMatchObject({ type: 'area', axis: { yAxisMax: 200000, numberSuffix: ' ₽', yAxisLabelText: { size: 30 } } })
    expect(applied.seriesStyles.Маржа.dualAxisSide).toBe('right')
    expect(applyChartTextStyle(applied, { fontFamily: 'Arial', color: '#ffffff' }).dualAxis?.left.axis?.yAxisLabelText).toMatchObject({ fontFamily: 'Arial', color: '#ffffff', size: 30 })
  })
  it('keeps continuous calendar coordinates and supports rows split by a series column', () => {
    const dates = [new Date('2024-01-01'), new Date('2024-01-02'), new Date('2024-12-31')]
    const dated: DataTable = { name: 'Даты', columns: ['Дата', 'Выручка', 'Маржа'], rows: dates.map((Дата, index) => ({ Дата, Выручка: 100000 + index * 10000, Маржа: 10 + index })) }
    const scene = compileDualAxisScene(dated, config({ xField: 'Дата' }))
    const option = renderScene(scene) as { xAxis: { type: string }; series: Array<{ name: string; data: Array<{ value: [number, number] }> }> }
    expect(option.xAxis.type).toBe('time')
    expect(option.series.find((series) => series.name === 'Выручка')?.data.map((point) => point.value[0])).toEqual(dates.map(Number))
    expect(option.series.find((series) => series.name === 'Маржа')?.data.map((point) => point.value[0])).toEqual(dates.map(Number))
    const long: DataTable = { name: 'Long', columns: ['Месяц', 'Показатель', 'Значение'], rows: [{ Месяц: 'Январь', Показатель: 'Выручка', Значение: 100000 }, { Месяц: 'Январь', Показатель: 'Маржа', Значение: 15 }] }
    const longConfig = config({ yField: 'Значение', yFields: ['Значение'], seriesField: 'Показатель' })
    expect(getChartPlugin('dual-axis').validate(long, longConfig).ok).toBe(true)
    expect(compileDualAxisScene(long, longConfig).plot.layers.map((layer) => layer.plot.series[0].name)).toEqual(['Выручка', 'Маржа'])
  })
  it('preserves settings and assignments in project files and rejects malformed settings', () => {
    const settings = dualAxisSettings(base)
    const source = config({ seriesStyles: { Маржа: { dualAxisSide: 'right' } }, dualAxis: { ...settings, right: { ...settings.right, axis: { numberSuffix: '%', yAxisMax: 40 } } } })
    const project = { format: 'viiiz-project' as const, version: 1 as const, updatedAt: new Date().toISOString(), table, types: { Месяц: 'text' as const, Выручка: 'number' as const, Маржа: 'number' as const, План: 'number' as const }, config: source, step: 'design' as const, multiplesMode: false }
    expect(parseProject(serializeProject(project)).config.dualAxis).toEqual(source.dualAxis)
    expect(() => parseProject(serializeProject({ ...project, config: { ...source, dualAxis: { ...settings, gridSide: 'invalid' } } } as unknown as typeof project))).toThrow()
  })
})
