import { randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { chartConfigSettingKeys } from '../features/projects/project'
import { chartInput, createChartFile } from './chart'

export function createServer() {
  const server = new McpServer({ name: 'viiiz', version: '1.0.0' })
  const defaults = createDefaultChartConfig() as unknown as Record<string, unknown>
  server.registerTool('get_chart_settings', { title: 'List chart settings', description: 'List editor settings and their default values for use in create_chart settings. Data bindings, chart type, title and source use their dedicated parameters.', inputSchema: {} }, async () => ({ content: [{ type: 'text', text: JSON.stringify(Object.fromEntries(chartConfigSettingKeys.filter(key => !['kind', 'xField', 'yField', 'yFields', 'seriesField', 'preferredDataSelection', 'title', 'source'].includes(key)).map(key => [key, Object.hasOwn(defaults, key) ? defaults[key] ?? null : null]))) }] }))
  server.registerTool('create_chart', {
    title: 'Create a Виииз chart',
    description: 'Create a new editable Виииз project for the supplied data, including all requested series and a short source. Set xFormat year for annual data, ySuffix % for values already in percent, xStep for label spacing, and colors for distinct series. For additional supported editor settings call get_chart_settings first. Use yLabels and rows.values for multiple series. Return this tool call’s embedded resource as the named .viiiz file. Do not reuse files from earlier calls. The actual chart appears in the Виииз editor.',
    inputSchema: chartInput,
  }, async input => {
    try {
      const file = createChartFile(input)
      const filename = `chart-${randomUUID()}.viiiz`
      return { content: [
        { type: 'text', text: `New project: ${input.title}; ${input.rows.length} rows; series: ${(input.yLabels ?? [input.yLabel]).join(', ')}. Save this resource exactly as UTF-8 in ${filename} and open it in Виииз. If your client cannot deliver a file, provide the exact JSON for the user to save.` },
        { type: 'resource', resource: { uri: `file:///${filename}`, mimeType: 'application/json', text: file } },
      ] }
    } catch (error) {
      return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : 'Could not create chart' }] }
    }
  })
  return server
}
