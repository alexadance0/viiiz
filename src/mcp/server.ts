import { createHash, randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { downloadHtml, downloadMime, downloadUri } from './download'
import { listChartTypes } from './chartTypes'
import { createKinds, lookupSettings, settingsInput } from './settings'
import { chartInput, createChartFile } from './chart'

export function createServer() {
  const server = new McpServer({ name: 'viiiz', version: '1.2.0' })
  server.registerResource('viiiz-download', downloadUri, { mimeType: downloadMime }, async () => ({
    contents: [{ uri: downloadUri, mimeType: downloadMime, text: downloadHtml,
      _meta: { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } },
        'openai/widgetDescription': 'The original editable Viiiz file with its own download button.' } }],
  }))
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
    description: 'Create a new editable Виииз project for the supplied data, including all requested series and a short source. Call list_chart_types(kind) for a typed table and roles example. Use either table + roles or the compact rows format, never both. For compact rows set xFormat year for annual data, ySuffix % for values already in percent, xStep for label spacing, and colors for distinct series. For additional supported editor settings call get_chart_settings first. Use yLabels and rows.values for multiple series. Deliver the original binary attachment directly with the client download button. Do not rewrite, copy, or regenerate the project, run Python, invent a link or draw another chart.',
    inputSchema: chartInput,
    _meta: { ui: { resourceUri: downloadUri }, 'openai/outputTemplate': downloadUri },
  }, async input => {
    try {
      const file = Buffer.from(createChartFile(input), 'utf8')
      const sha256 = createHash('sha256').update(file).digest('hex')
      const filename = `chart-${randomUUID()}.viiiz`
      const blob = file.toString('base64')
      return { structuredContent: { filename, sha256, bytes: file.length },
        _meta: { viiiz: { filename, sha256, blob, title: input.title } }, content: [
        { type: 'text', text: `New project: ${input.title}; ${input.kind}, ${input.table?.rows.length ?? input.rows?.length} rows. Original attachment: ${filename}. The download button is in the widget. Do not generate any file or link. SHA-256: ${sha256}.` },
        { type: 'resource', resource: { uri: `file:///${filename}`, mimeType: 'application/octet-stream', blob } },
      ] }
    } catch (error) {
      return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : 'Could not create chart' }] }
    }
  })
  return server
}
