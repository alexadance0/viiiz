import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { z } from 'zod'
import { parseProject } from '../../features/projects/project'
import { chartInput, createChartFile } from '../chart'
import { examples } from './catalog'

it('uses distinct safe gallery identifiers', () => {
  expect(new Set(examples.map((e) => e.id)).size).toBe(examples.length)
  for (const e of examples) expect(e.id).toMatch(/^[a-z0-9-]{1,64}$/)
})

it.each(examples)('ships editable $id with preview', ({ id, input }) => {
  const file = readFileSync('public/examples/' + id + '.viiiz', 'utf8')
  const generated = createChartFile(z.strictObject(chartInput).parse(input))
  expect(parseProject(file)).toEqual({ ...parseProject(generated), updatedAt: expect.any(String) })
  expect(
    readFileSync('public/examples/' + id + '.png')
      .subarray(1, 4)
      .toString(),
  ).toBe('PNG')
})

it('only transfers compatible style and respects overrides', () => {
  const input = {
    kind: 'line' as const,
    exampleId: 'peak-context',
    title: 'Тест',
    xLabel: 'Год',
    yLabel: 'Цена',
    rows: [
      { x: 2020, y: 42 },
      { x: 2021, y: 55 },
    ],
    colors: ['#aa3322'],
    settings: { showDirectLabels: false },
  }
  const file = createChartFile(input)
  expect(file).toContain('#aa3322')
  expect(file).not.toContain('Север')
  expect(file).toContain('"showDirectLabels":false')
  expect(() => createChartFile({ ...input, kind: 'bar' })).toThrow(/same kind/)
})

it.each(['survey', 'rank-focus', 'mirror', 'paired', 'aligned'])('uses a vertical grid for %s and allows overrides', id => {
  const input = examples.find(item => item.id === id)!.input
  const config = parseProject(createChartFile({ ...input, settings: undefined })).config
  expect(config).toMatchObject({ showXTicks: false, showHorizontalGrid: false, showVerticalGrid: true })
  const manual = { showXTicks: true, showHorizontalGrid: true, showVerticalGrid: false }
  expect(parseProject(createChartFile({ ...input, settings: manual })).config).toMatchObject(manual)
})

it.each(['survey','rank-focus'])('keeps category names when reducing the scale on %s',id=>{
  const input=examples.find(item=>item.id===id)!.input
  const config=parseProject(createChartFile(input)).config
  expect(config.showXAxisLabels).not.toBe(false)
  expect(config).toMatchObject({showValues:true,showVerticalGrid:false,showYAxisLabels:false})
})

it('maps the shared values switch to flat treemap leaves unless overridden',()=>{
  const input=examples.find(item=>item.id==='treemap')!.input
  expect(parseProject(createChartFile(input)).config.treemapShowLeafValues).toBe(true)
  expect(parseProject(createChartFile({...input,settings:{showValues:true,treemapShowLeafValues:false}})).config.treemapShowLeafValues).toBe(false)
})

it('shares outer axes by default and respects repeated panel labels', () => {
  const input = examples.find(e=>e.id==='markets')!.input
  const chart = (overrides:object) => parseProject(createChartFile(z.strictObject(chartInput).parse({
    ...input, composition:{...input.composition,sharedScaleLabels:undefined,sharedXScale:undefined,...overrides},
  }))).config.multiples
  expect(chart({})).toMatchObject({sharedScaleLabels:'outer',sharedXScale:true})
  const manual = {sharedScaleLabels:'all',sharedXScale:false,sharedCategoryLabels:false,equalCategorySpacing:false}
  expect(chart(manual)).toMatchObject(manual)
})
