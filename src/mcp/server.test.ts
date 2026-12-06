import { createServer as createHttpServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import handler from './handler'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createServer } from './server'
import { parseProject } from '../features/projects/project'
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
    const data = [
      [1999,56,20.3,5.6,9.3,9],[2000,57.7,20.1,5.5,8.2,8.4],[2001,58.1,21.2,6.9,5.6,7.8],[2002,54.7,25.1,6.9,5.3,7.8],
      [2003,54,27.5,7.2,4.9,7.4],[2004,53.7,28.1,7.2,4.8,7.5],[2005,55.8,26.1,6.9,4.6,7.6],[2006,55.6,26.4,7.8,3.3,8],
      [2007,52.9,27.1,9.2,4,8.5],[2008,55.4,26.5,7,4.7,8],[2009,54.6,27.2,7,3.7,8.7],[2010,56.5,25.4,6.3,4.1,9.2],
      [2011,57.7,24.9,5.2,4,9.1],[2012,56.2,25.3,5.9,3.7,9.9],[2013,55.7,24.3,6.1,4,10.8],[2014,60.1,20.1,4.6,4.2,9.3],
      [2015,62.2,17.9,4.4,3.9,9],[2016,63.7,17.7,4,4.3,8.3],[2017,62.3,19,4.1,3.7,8.9],[2018,60.4,20.4,4.3,4.2,8.3],
      [2019,60.8,19.4,4.3,4.3,8.9],[2020,60.9,19.2,4.4,3.9,9.2],[2021,61.9,17.8,4.4,3.3,10.4],[2022,61.7,18.4,4.1,4,9.2],
      [2023,61.4,18.1,4.1,4.6,12.8],[2024,63.2,16.3,4,4.8,13],
    ]
    const labels = ['Доллар США', 'Евро', 'Фунт стерлингов', 'Японская иена', 'Другие валюты']
    const args = { title: 'Валютная структура банковских обязательств', kind: 'line', xLabel: 'Год', yLabels: labels, source: 'Банк международных расчётов; расчёты ФРС США', rows: data.map(([x, ...values]) => ({ x, values })) }
    const call = async () => {
      const result = await client.callTool({ name: 'create_chart', arguments: args })
      expect(result.isError).not.toBe(true)
      return (result.content as Array<{ type: string; resource?: { uri: string; text: string } }>).find(item => item.type === 'resource')!.resource!
    }
    const first = await call(), second = await call()
    expect(first.uri).not.toBe(second.uri)
    const project = parseProject(first.text)
    expect(project.table.columns).toEqual(['Год', ...labels])
    expect(project.table.rows).toEqual(data.map(([year, ...values]) => Object.fromEntries([['Год', year], ...labels.map((label, i) => [label, values[i]])])))
    expect(project.config).toMatchObject({ title: args.title, source: args.source, showSource: true, showLegend: true, yFields: labels })
    const scene = compileNativeLineScene(project.table, project.config)
    expect(scene.plot.series.map(series => series.name)).toEqual(labels)
    expect(scene.plot.series.map(series => series.points.length)).toEqual([26, 26, 26, 26, 26])
  })
  it('rejects mismatched series lengths', async () => {
    const result = await client.callTool({ name: 'create_chart', arguments: { title: 'x', kind: 'line', xLabel: 'x', yLabels: ['a', 'b'], rows: [{ x: 1, values: [2] }] } })
    expect(result.isError).toBe(true)
  })
  it('rejects invalid data without returning a project', async () => {
    const result = await client.callTool({ name: 'create_chart', arguments: { ...input, kind: 'scatter' } })
    expect(result.isError).toBe(true)
    expect(JSON.stringify(result)).toContain('numeric x')
  })
})
