import { createHash } from 'node:crypto'
import { createServer as createHttpServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import handler from './handler'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createServer } from './server'
import { chartRegistry } from '../core/chartRegistry'
import { parseProject } from '../features/projects/project'
import generated from './catalog.generated.json' with { type: 'json' }
import { currencyData } from './currencyData.fixture'
import { compileNativeLineScene } from '../features/chart-types/line/compiler'

// Real Chromium preparation is exercised in mcp-download.spec.ts.
vi.mock('./render', () => ({ renderChart: async (file: string) => ({ file }) }))

function widgetFile(result: Record<string, unknown>) {
  const { filename, blob } = (result._meta as { viiiz: { filename: string; blob: string } }).viiiz
  expect(result.content).not.toContainEqual(expect.objectContaining({ type: 'resource' }))
  expect(JSON.stringify([result.content, result.structuredContent])).not.toContain(blob)
  const bytes = Buffer.from(blob, 'base64')
  expect(result.structuredContent).toMatchObject({ filename, bytes: bytes.length })
  expect(result._meta).toMatchObject({ viiiz: { sha256: createHash('sha256').update(bytes).digest('hex') } })
  expect(result.structuredContent).not.toHaveProperty('sha256')
  expect(JSON.stringify(result.content)).not.toMatch(/SHA-256|[a-f0-9]{64}/i)
  return { filename, text: bytes.toString('utf8') }
}

const server = createServer()
let client: Client
let http: Server | undefined
beforeAll(async () => {
  client = new Client({ name: 'test-client', version: '1.0.0' })
  if (process.env.MCP_HTTP_TEST) {
    http = createHttpServer((req, res) => { void handler(req, res) })
    await new Promise<void>((resolve, reject) => { http!.once('error', reject); http!.listen(0, '127.0.0.1', resolve) })
    const address = http.address()
    if (!address || typeof address === 'string') throw new Error('Missing server address')
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${address.port}/api/mcp`)))
  } else {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
    await server.connect(serverTransport)
    await client.connect(clientTransport)
  }
})
afterAll(async () => { await client?.close(); await server.close(); if (http?.listening) await new Promise<void>(resolve => http!.close(() => resolve())) })

describe('MCP chart creation', () => {
  const input = { title: 'Продажи', kind: 'bar', xLabel: 'Месяц', yLabel: 'Продажи', rows: [{ x: 'Январь', y: 12 }, { x: 'Февраль', y: 20 }] }
  it('advertises the Viiiz brand in server metadata', () => {
    expect(client.getServerVersion()).toMatchObject({ title: 'Виииз',
      icons: [{ src: expect.stringMatching(/[/]viiiz-mcp[.]png$/), mimeType: 'image/png', sizes: ['256x256'] }] })
  })
  it('publishes the download widget on create_chart', async () => {
    const tool = (await client.listTools()).tools.find(t => t.name === 'create_chart')!
    const uri = tool._meta?.['openai/outputTemplate'] as string
    expect(tool._meta?.ui).toEqual({ resourceUri: uri })
    const { contents } = await client.readResource({ uri })
    expect(contents[0].mimeType).toBe('text/html;profile=mcp-app')
    expect(contents[0]).toMatchObject({ text: expect.stringContaining('Скачать .viiiz') })
  })
  it('returns an editable project over MCP', async () => {
    expect((await client.listTools()).tools.map(tool => tool.name)).toContain('create_chart')
    const result = await client.callTool({ name: 'create_chart', arguments: input })
    expect(result.isError).not.toBe(true)
    const resource = widgetFile(result)
    expect(resource.filename).toMatch(/^chart-[a-f0-9-]+\.viiiz$/)
    const project = parseProject(resource.text)
    expect(project.table.rows).toEqual([{ Месяц: 'Январь', Продажи: 12 }, { Месяц: 'Февраль', Продажи: 20 }])
    expect(project.config).toMatchObject({ kind: 'bar', xField: 'Месяц', yField: 'Продажи', title: 'Продажи' })
  })
  it('preserves all currency series and source and gives each result its own file', async () => {
    const data = currencyData
    const labels = ['Доллар США', 'Евро', 'Фунт стерлингов', 'Японская иена', 'Другие валюты']
    const args = { title: 'Валютная структура банковских обязательств', kind: 'line', xLabel: 'Год', yLabels: labels, source: 'Банк международных расчётов; расчёты ФРС США', xFormat: 'year', xStep: 5, ySuffix: '%', rows: data.map(([x, ...values]) => ({ x, values })) }
    const call = async () => {
      const result = await client.callTool({ name: 'create_chart', arguments: args })
      expect(result.isError).not.toBe(true)
      return widgetFile(result)
    }
    const first = await call(), second = await call()
    expect(first.filename).not.toBe(second.filename)
    const project = parseProject(first.text)
    expect(project.table.columns).toEqual(['Год', ...labels])
    expect(project.table.rows).toEqual(data.map(([year, ...values]) => Object.fromEntries([['Год', new Date(year, 0, 1)], ...labels.map((label, i) => [label, values[i]])])))
    expect(project.config).toMatchObject({ title: args.title, source: 'Источник: ' + args.source, showSource: true, showLegend: true, yFields: labels, xAxisStep: 5, xAxisLabelRotate: 0, numberSuffix: '%' })
    expect(project.table.rawRows?.map(row => row['Год'])).toEqual(data.map(([year]) => year))
    expect(project.types['Год']).toBe('date')
    const scene = compileNativeLineScene(project.table, project.config)
    expect(scene.plot.series.map(series => series.name)).toEqual(labels)
    expect(scene.plot.series.map(series => series.points.length)).toEqual([26, 26, 26, 26, 26])
    expect(scene.plot.dateAxis).toMatchObject({ step: { unit: 'year', count: 5 } })
    expect(scene.plot.categoryLabelPlan.rotation).toBe(0)
    expect(scene.plot.series.map(series => series.stroke.color)).toEqual(['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#7A5A00'])
  })
  it('rejects mismatched series lengths', async () => {
    const result = await client.callTool({ name: 'create_chart', arguments: { title: 'x', kind: 'line', xLabel: 'x', yLabels: ['a', 'b'], rows: [{ x: 1, values: [2] }] } })
    expect(result.isError).toBe(true)
  })
  it('applies validated editor settings and rejects invalid settings', async () => {
    const args = { title: 'Настройки', kind: 'line', xLabel: 'Год', yLabel: 'Значение', xFormat: 'year', ySuffix: '%', settings: { showLegend: false, gridColor: '#123456', lineColorDistribution: 'last' }, rows: [{ x: 2020, y: 10 }, { x: 2021, y: 20 }] }
    const result = await client.callTool({ name: 'create_chart', arguments: args })
    const resource = widgetFile(result)
    expect(parseProject(resource.text).config).toMatchObject({ gridColor: '#123456', showLegend: false, numberSuffix: '%', lineColorDistribution: 'last' })
    const unknown = await client.callTool({ name: 'create_chart', arguments: { ...args, settings: { unknownSetting: true } } })
    expect(unknown.isError).toBe(true)
    const invalid = await client.callTool({ name: 'create_chart', arguments: { ...args, settings: { gridColor: 17 } } })
    expect(invalid.isError).toBe(true)
    const badYear = await client.callTool({ name: 'create_chart', arguments: { ...args, rows: [{ x: 20, y: 10 }] } })
    expect(badYear.isError).toBe(true)
  })
  it('rejects invalid data without returning a project', async () => {
    const result = await client.callTool({ name: 'create_chart', arguments: { ...input, kind: 'scatter' } })
    expect(result.isError).toBe(true)
    expect(JSON.stringify(result)).toContain('numeric x')
  })
})

describe('MCP settings reference', () => {
  async function lookup(args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name: 'get_chart_settings', arguments: args })
    expect(result.isError).not.toBe(true)
    return JSON.parse((result.content as Array<{ text: string }>)[0].text)
  }

  it('paginates the whole editor inventory, including settings without defaults', async () => {
    const keys = new Set<string>()
    let offset = 0
    do {
      const page = await lookup({ offset, limit: 30 })
      expect(page.items.length).toBeGreaterThan(0)
      for (const item of page.items) {
        expect(item.description).toBeTruthy()
        expect(item.schema).toBeDefined()
        expect(keys.has(item.key)).toBe(false)
        keys.add(item.key)
      }
      offset = page.nextOffset
      if (offset === null) expect(keys.size).toBe(page.total)
    } while (offset !== null)
    expect(keys).toEqual(new Set(Object.keys(generated.catalog)))
    expect(keys.has('legendLabelColorByCategory')).toBe(true)
  })

  it('distinguishes editor-only fields, dedicated arguments, and actual editable fields', async () => {
    const page = await lookup({ keys: ['kind', 'xField', 'multiples', 'sharedXPointInset', 'xAxisStartLabel', 'legendPosition', 'missingKey'] })
    expect(page.unknownKeys).toEqual(['missingKey'])
    expect(page.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'kind', access: 'parameter', parameter: 'kind' }),
      expect.objectContaining({ key: 'xField', parameter: 'xLabel' }),
      expect.objectContaining({ key: 'multiples', access: 'editor' }),
      expect.objectContaining({ key: 'sharedXPointInset', access: 'internal' }),
      expect.objectContaining({ key: 'xAxisStartLabel', access: 'deprecated' }),
      expect.objectContaining({ key: 'legendPosition', access: 'settings', editorDefault: 'top' }),
    ]))
    expect((await lookup({ group: 'scatter', kind: 'line' })).total).toBe(0)
    expect((await lookup({ group: 'legend', query: 'маркер', kind: 'line' })).items[0].key).toBe('legendMarker')
    expect((await lookup({ kind: 'sankey', keys: ['sankeyTargetField'] })).items[0].parameter).toBe('roles.target')
  })

  const chart = { title: 'Валюты', xLabel: 'Год', yLabel: 'Доллар США', kind: 'line', rows: [{ x: 2023, y: 61.4 }, { x: 2024, y: 63.2 }] }
  it('discovers and round-trips nested series settings, annotations and legend options', async () => {
    const page = await lookup({ kind: 'line', access: 'settings', query: 'markerShape', keys: ['seriesStyles'] })
    const [series] = page.items
    const style = series.schema.additionalProperties.properties
    expect(style.markerShape.enum).toContain('diamond')
    expect(style.markerSize).toMatchObject({ minimum: 2, maximum: 80 })
    const settings = { seriesStyles: series.example, legendLabelColorByCategory: true, showLegend: true,
      annotations: (await lookup({ keys: ['annotations'] })).items[0].example, legendMarker: 'circle', legendPosition: 'bottom' }
    const result = await client.callTool({ name: 'create_chart', arguments: { ...chart, settings } })
    expect(result.isError).not.toBe(true)
    const resource = widgetFile(result)
    expect(parseProject(resource.text).config).toMatchObject(settings)
  })
  it('rejects invalid enums, ranges, nested keys and protected fields before export', async () => {
    for (const settings of [{ legendPosition: 'middle' }, { seriesStyles: { USD: { markerShape: 'square' } } },
      { seriesStyles: { USD: { markerSize: 81 } } }, { seriesStyles: { USD: { invented: 1 } } },
      { canvasWidth: 10001 }, { valueLabelCount: 0 }, { kind: 'bar' }, { scatterPointSize: 20 }, { title: 'override' }]) {
      const result = await client.callTool({ name: 'create_chart', arguments: { ...chart, settings } })
      expect(result.isError, JSON.stringify(settings)).toBe(true)
      expect(JSON.stringify(result.content)).toContain(Object.keys(settings)[0])
    }
  })
})

describe('Chart registry and data roles', () => {
  async function types(args: Record<string, unknown> = {}) {
    const response = await client.callTool({ name: 'list_chart_types', arguments: args })
    return JSON.parse((response.content as Array<{ text: string }>)[0].text)
  }
  it('creates a project for every registered kind from its public example', async () => {
    const items = await types()
    expect(items.map((item: { kind: string }) => item.kind)).toEqual(chartRegistry.map(p => p.id))
    for (const plugin of chartRegistry) {
      const { example } = await types({ kind: plugin.id })
      const response = await client.callTool({ name: 'create_chart', arguments: example })
      expect(response.isError, plugin.id + ': ' + JSON.stringify(response.content).slice(0, 350)).not.toBe(true)
      const resource = widgetFile(response)
      const { table, config } = parseProject(resource.text)
      expect(config.kind).toBe(plugin.id)
      expect(plugin.validate(table, config).ok).toBe(true)
      expect(plugin.compile(table, config)).toBeDefined()
    }
  }, 30000)
})

describe('Column bindings', () => {
  const columns = [
    { name: 'Период', type: 'year' }, { name: 'Продажи', type: 'number' },
    { name: 'План', type: 'number' }, { name: 'Доля', type: 'number' }, { name: 'Город', type: 'text' },
  ]
  const table = { columns, rows: [[2023, 10, 11, 0.3, 'Омск'], [2024, 20, 21, 0.6, 'Томск']] }
  async function create(kind: string, roles: Record<string, unknown>, options: Record<string, unknown> = {}) {
    const result = await client.callTool({ name: 'create_chart', arguments: { kind, title: 'Проверка', table, roles, ...options } })
    if (result.isError) throw Error(JSON.stringify(result.content))
    return parseProject(widgetFile(result).text)
  }
  it('keeps left and right assignments, series appearance, and unused columns', async () => {
    const project = await create('dual-axis', { x: 'Период', left: ['Продажи','План'], right: ['Доля'] },
      { settings: { seriesStyles: { План: { color: '#123456' } } } })
    expect(project.table.rows[0]).toMatchObject({ Период: new Date(2023, 0, 1), Город: 'Омск' })
    expect(project.table.rawRows?.[0].Период).toBe(2023)
    expect(project.config.seriesStyles).toMatchObject({ Продажи: { dualAxisSide: 'left' }, План: { dualAxisSide: 'left', color: '#123456' }, Доля: { dualAxisSide: 'right' } })
  })
  it('handles a long table with repeated X values and two series', async () => {
    const long = { columns, rows: [...table.rows, [2023, 12, 12, 0.2, 'Томск'], [2024, 15, 15, 0.4, 'Омск']] }
    const project = await create('line', { x: 'Период', y: ['Продажи'], series: 'Город' }, { table: long })
    expect(compileNativeLineScene(project.table, project.config).plot.series.map(s => s.name)).toEqual(['Омск','Томск'])
  })
  it('applies auxiliary columns to the requested roles only', async () => {
    const bubble = await create('bubble', { x: 'План', y: ['Продажи'], size: 'Доля', color: 'Город', label: 'Город' })
    expect(bubble.config).toMatchObject({ scatterSizeField: 'Доля', scatterColorField: 'Город', scatterLabelField: 'Город', yFields: ['Продажи'] })
    expect(bubble.config.distributionLabelField).toBeUndefined()
    const histogram = await create('histogram', { y: ['Продажи'], group: 'Город', label: 'Период' })
    expect(histogram.config).toMatchObject({ distributionGroupField: 'Город', distributionLabelField: 'Период' })
    expect(histogram.config.waterfallGroupField).toBeUndefined()
  })
  it('rejects invalid roles, types, table widths, and incompatible editor data', async () => {
    const xy = { x: 'План', y: ['Продажи'] }
    await expect(create('bubble', xy)).rejects.toThrow('size')
    await expect(create('bubble', { ...xy, size: 'Город' })).rejects.toThrow('numeric')
    await expect(create('line', { ...xy, order: 'Период' })).rejects.toThrow('order')
    await expect(create('line', { ...xy, y: ['Нет'] })).rejects.toThrow('unknown column')
    await expect(create('line', { ...xy, y: ['План'] })).rejects.toThrow('separate')
    await expect(create('line', xy, { table: { columns, rows: [[2024, 5]] } })).rejects.toThrow('cells')
    await expect(create('line', xy, { settings: { scatterSizeField: 'Доля' } })).rejects.toThrow('protected')
    await expect(create('dual-axis', { x: 'Период', left: ['План'], right: ['План'] })).rejects.toThrow('duplicate')
    await expect(create('map-usa', { x: 'Город', y: ['План'] })).rejects.toThrow('xField')
    await expect(create('sankey', { x: 'Город', target: 'Город', y: ['План'] })).rejects.toThrow('sankeyTargetField')
  })
})

it('finds gallery compositions and reads an actual preview by catalog ID', async () => {
  const results = await client.callTool({name:'search_examples',arguments:{group:'Композиции',kind:'scatter'}})
  expect(JSON.stringify(results.content)).toContain('paired-scatter')
  const preview = await client.callTool({name:'get_example',arguments:{id:'paired-scatter'}})
  expect(preview.content).toMatchObject([{type:'text'},{type:'image',mimeType:'image/png'}])
  expect((await client.callTool({name:'get_example',arguments:{id:'../test'}})).isError).toBe(true)
})

it('offers a usable annotation example on demand through plan_chart', async () => {
  const result = await client.callTool({ name:'plan_chart', arguments:{goal:'trend',annotationHelp:true} })
  const {annotationSkill} = JSON.parse((result.content as {text:string}[])[0].text)
  const note = JSON.parse(annotationSkill.split('```json')[1].split('```')[0])
  const response = await client.callTool({name:'create_chart',arguments:{
    title:'Пики',kind:'line',xLabel:'Год',yLabels:['Спиннеры','Поп-иты'],
    rows:[1,70,2,1,1,60,1].map((n,i)=>({x:2016+i,values:[n,i===5?90:1]})),callouts:[note],
  }})
  const {config}=parseProject(widgetFile(response).text)
  expect(config.decorations).toHaveLength(2)
  expect(config.annotations[0].html).toContain('#B32630')
})

it('offers only the final chart and separate task and chart choices when storage is enabled', async () => {
  const session=new Client({name:'review',version:'1'})
  const [a,b]=InMemoryTransport.createLinkedPair()
  const service=createServer('test')
  await service.connect(b)
  await session.connect(a)
  try {
    const {tools}=await session.listTools()
    expect(tools.filter(t=>t._meta?.['openai/outputTemplate']).map(t=>t.name)).toEqual(['analyze_data','choose_chart_type','show_chart'])
    const response=await session.callTool({name:'prepare_chart',arguments:{
      table:{columns:[{name:'Год',type:'year'},{name:'Цена',type:'number'}],rows:[[2019,14],[2020,21]]},keys:['showLegend'],
    }})
    const plan=JSON.parse((response.content as {text:string}[])[0].text)
    expect(plan.create).toEqual({kind:'line',roles:{x:'Год',y:['Цена']}})
    expect(plan.references.length).toBeGreaterThan(0)
    expect(plan.settings.items[0].key).toBe('showLegend')
    const invalid=await session.callTool({name:'update_chart',arguments:{
      projectId:'550e8400-e29b-41d4-a716-446655440000',revision:1,changes:{unknown:true},
    }})
    expect(invalid.isError).toBe(true)
  } finally { await session.close(); await service.close() }
})

it('loads only the requested reference guides through MCP and rejects arbitrary file paths', async()=>{
  const plan=(skills:string[])=>client.callTool({name:'plan_chart',arguments:{goal:'trend',skills}})
  const response=await plan(['reference','typography','annotations'])
  const {skills}=JSON.parse((response.content as {text:string}[])[0].text)
  expect(Object.keys(skills)).toEqual(['reference','typography','annotations'])
  expect(skills.reference).toContain('PNG')
  expect((await plan(['../unknown'])).isError).toBe(true)
})

it('accepts contextual task titles but only recommends supported stories with computed facts',async()=>{
  const result=await client.callTool({name:'analyze_data',arguments:{
    table:{columns:[{name:'Год',type:'year'},{name:'А'},{name:'Б'}],rows:[[2021,40,30],[2022,31,29]]},
    proposals:[{intent:'parts',task:'Доли рынка'},{intent:'leader',series:'А',task:'Как менялся отрыв компании А?'},{intent:'latest',task:'Сопоставить выручку за последний год'}],
  }})
  const data=result.structuredContent as {choices:{title:string;reason?:string}[]}
  expect(data.choices[0].title).toBe('Как менялся отрыв компании А?')
  expect(data.choices[0].reason).toContain('2.')
  expect(data.choices[1].title).toBe('Сопоставить выручку за последний год')
  expect(data.choices.slice(1).every(c=>!c.reason)).toBe(true)
  expect(data.choices.some(c=>c.title==='Доли рынка')).toBe(false)
})

it('passes the selected task to a separate picker and skips a redundant choice for a single type',async()=>{
  const table={columns:[{name:'Год',type:'year'},{name:'А'},{name:'Б'}],rows:[[2021,40,30],[2022,31,29]]}
  const analysis=await client.callTool({name:'analyze_data',arguments:{table,proposals:[{intent:'delta',task:'Сравнить изменения продаж'}]}})
  const {choices}=analysis.structuredContent as {choices:{intent:string;title:string}[]}
  const picker=await client.callTool({name:'choose_chart_type',arguments:{table,task:{intent:choices[0].intent,task:choices[0].title}}})
  expect(picker.structuredContent).toMatchObject({stage:'type',task:'Сравнить изменения продаж'})
  const result=picker.structuredContent as {choices:{charts:{kind:string}[]}[]}
  expect(result.choices.map(c=>c.charts[0].kind)).toEqual(['dumbbell','slope','bar','arrow-plot'])
  const numeric={columns:[{name:'Цена',type:'number'},{name:'Спрос'}],rows:[[100,40],[120,30]]}
  const single=await client.callTool({name:'analyze_data',arguments:{table:numeric}})
  expect((single.structuredContent as typeof result).choices[0].charts).toEqual([{kind:'scatter',label:'Диаграмма рассеяния'}])
})
