import { expect, it } from 'vitest'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { samePlotConfig } from './chartPlotConfig'

it('repositions automatic labels when an annotation moves without invalidating equal projected copies', () => {
  const config = { ...createDefaultChartConfig(), showValues: true }
  config.annotations = [{ id: 'text', x: 100, y: 100, width: 150, fontFamily: config.valueText.fontFamily, fontSize: 16, backgroundColor: 'transparent', borderColor: 'transparent', textAlign: 'left', fragments: [{ id: 'run', text: 'Explanation', color: config.valueText.color, bold: false, italic: false }] }]
  expect(samePlotConfig(config, { ...config, annotations: structuredClone(config.annotations) })).toBe(true)
  expect(samePlotConfig(config, { ...config, annotations: config.annotations.map((annotation) => ({ ...annotation, y: 200 })) })).toBe(false)
})
