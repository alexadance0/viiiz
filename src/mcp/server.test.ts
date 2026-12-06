import { createServer as createHttpServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import handler from '../../api/mcp'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createServer } from './server'
import { parseProject } from '../features/projects/project'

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
    expect(resource?.uri).toBe('file:///chart.viiiz')
    const project = parseProject(resource!.text)
    expect(project.table.rows).toEqual([{ Месяц: 'Январь', Продажи: 12 }, { Месяц: 'Февраль', Продажи: 20 }])
    expect(project.config).toMatchObject({ kind: 'bar', xField: 'Месяц', yField: 'Продажи', title: 'Продажи' })
  })
  it('rejects invalid data without returning a project', async () => {
    const result = await client.callTool({ name: 'create_chart', arguments: { ...input, kind: 'scatter' } })
    expect(result.isError).toBe(true)
    expect(JSON.stringify(result)).toContain('numeric x')
  })
})
