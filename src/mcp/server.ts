import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { chartInput, createChartFile } from './chart'

export function createServer() {
  const server = new McpServer({ name: 'viiiz', version: '1.0.0' })
  server.registerTool('create_chart', {
    title: 'Create a Виииз chart',
    description: 'Create an editable .viiiz project. Return the embedded JSON resource to the user as a UTF-8 file named chart.viiiz; if the client cannot create files, provide the exact JSON and ask the user to save it with that extension. The project can be opened in Виииз.',
    inputSchema: chartInput,
  }, async input => {
    try {
      const file = createChartFile(input)
      return { content: [
        { type: 'text', text: 'Save the embedded resource text exactly as UTF-8 in a file named chart.viiiz, then open it in Виииз. If your client cannot deliver a file, provide the exact JSON for the user to save.' },
        { type: 'resource', resource: { uri: 'file:///chart.viiiz', mimeType: 'application/json', text: file } },
      ] }
    } catch (error) {
      return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : 'Could not create chart' }] }
    }
  })
  return server
}
