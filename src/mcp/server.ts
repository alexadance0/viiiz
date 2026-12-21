import { randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { listChartTypes } from './chartTypes'
import { createKinds, lookupSettings, settingsInput } from './settings'
import { chartInput, createChartFile } from './chart'

export function createServer() {
  const server = new McpServer({ name: 'viiiz', version: '1.0.0' })
  server.registerTool('list_chart_types', {
    title: 'Типы графиков и роли столбцов',
    description: 'List all editor chart kinds. With kind, return required and optional roles, limits, and a working create_chart example. Use exact column names.',
    inputSchema: { kind: createKinds.optional() },
    annotations: { readOnlyHint: true },
  }, async ({ kind }) => ({ content: [{ type: 'text', text: JSON.stringify(listChartTypes(kind)) }] }))
  server.registerTool('get_chart_settings', {
    title: 'Справочник настроек Виииз',
    description: 'Search editor settings by kind, group, query or keys. Use access=settings and kind for writable options. Read schema, examples and nextOffset. For line markers request seriesStyles. For legend use group legend.',
    inputSchema: settingsInput,
    annotations: { readOnlyHint: true },
  }, async input => ({ content: [{ type: 'text', text: JSON.stringify(lookupSettings(input)) }] }))
  server.registerTool('create_chart', {
    title: 'Create a Виииз chart',
    description: 'Create a new editable Виииз project for the supplied data, including all requested series and a short source. Call list_chart_types(kind) for a typed table and roles example. Use either table + roles or the compact rows format, never both. For compact rows set xFormat year for annual data, ySuffix % for values already in percent, xStep for label spacing, and colors for distinct series. For additional supported editor settings call get_chart_settings first. Use yLabels and rows.values for multiple series. Return this tool call’s embedded resource as the named .viiiz file. Do not reuse files from earlier calls. The actual chart appears in the Виииз editor.',
    inputSchema: chartInput,
  }, async input => {
    try {
      const file = createChartFile(input)
      const filename = `chart-${randomUUID()}.viiiz`
      return { content: [
        { type: 'text', text: `New project: ${input.title}; ${input.kind}, ${input.table?.rows.length ?? input.rows?.length} rows. Save this resource exactly as UTF-8 in ${filename} and open it in Виииз. If your client cannot deliver a file, provide the exact JSON for the user to save.` },
        { type: 'resource', resource: { uri: `file:///${filename}`, mimeType: 'application/json', text: file } },
      ] }
    } catch (error) {
      return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : 'Could not create chart' }] }
    }
  })
  return server
}
