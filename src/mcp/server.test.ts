import { createServer as createHttpServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import handler from './handler'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createServer } from './server'
import { parseProject } from '../features/projects/project'
import { currencyData } from './currencyData.fixture'
import { compileNativeLineScene } from '../features/chart-types/line/compiler'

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
  it('returns an editable project over MCP', async () => {
    expect((await client.listTools()).tools.map(tool => tool.name)).toContain('create_chart')
    const result = await client.callTool({ name: 'create_chart', arguments: input })
    expect(result.isError).not.toBe(true)
    const content = result.content as Array<{ type: string; resource?: { uri: string; text: string } }>
    const resource = content.find(item => item.type === 'resource')?.resource
    expect(resource?.uri).toMatch(/^file:\/\/\/chart-[a-f0-9-]+\.viiiz$/)
    const project = parseProject(resource!.text)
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
      return (result.content as Array<{ type: string; resource?: { uri: string; text: string } }>).find(item => item.type === 'resource')!.resource!
    }
    const first = await call(), second = await call()
    expect(first.uri).not.toBe(second.uri)
    const project = parseProject(first.text)
    expect(project.table.columns).toEqual(['Год', ...labels])
    expect(project.table.rows).toEqual(data.map(([year, ...values]) => Object.fromEntries([['Год', String(year)], ...labels.map((label, i) => [label, values[i]])])))
    expect(project.config).toMatchObject({ title: args.title, source: args.source, showSource: true, showLegend: true, yFields: labels, xAxisStep: 5, xAxisLabelRotate: 0, numberSuffix: '%' })
    expect(project.table.rawRows?.map(row => row['Год'])).toEqual(data.map(([year]) => year))
    expect(project.types['Год']).toBe('text')
    const scene = compileNativeLineScene(project.table, project.config)
    expect(scene.plot.series.map(series => series.name)).toEqual(labels)
    expect(scene.plot.series.map(series => series.points.length)).toEqual([26, 26, 26, 26, 26])
    expect(scene.plot.categoryLabelPlan.interval).toBe(4)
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
    const resource = (result.content as Array<{ type: string; resource?: { text: string } }>).find(item => item.type === 'resource')?.resource
    expect(parseProject(resource!.text).config).toMatchObject({ gridColor: '#123456', showLegend: false, numberSuffix: '%', lineColorDistribution: 'last' })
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
