import { clientVersion, versioned } from '../version'
import { readFile } from 'node:fs/promises'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { createKinds } from '../settings'
import { examples, groups } from './catalog'

export function registerExampleTools(server: McpServer) {
  const annotations = { readOnlyHint: true, openWorldHint: false }
  server.registerTool(
    'search_examples',
    {
      title: 'Найти эталонный график',
      description:
        'Find Viiiz editorial techniques by task, kind or Russian keywords. For panels use group Композиции. Inspect a match with get_example before adapting it.',
      inputSchema: { clientVersion,
        group: z.enum(groups).optional(),
        kind: createKinds.optional(),
        query: z.string().max(120).optional(),
        limit: z.number().int().min(1).max(25).optional(),
      },
      annotations,
    },
    versioned(async ({ group, kind, query, limit }) => {
      const terms = query?.toLowerCase().split(/\s+/).filter(Boolean) ?? []
      const items = examples
        .filter((e) => (!group || group === e.group) && (!kind || kind === e.input.kind))
        .map(({ input, ...info }) => ({ ...info, kind: input.kind, panels: !!input.composition }))
        .map((item) => {
          const text = Object.values(item).join(' ').toLowerCase()
          return { item, score: terms.filter((term) => text.includes(term)).length }
        })
        .filter((e) => !terms.length || e.score)
        .sort((a, b) => b.score - a.score)
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ total: items.length, items: items.slice(0, limit ?? 5).map((e) => e.item) }),
          },
        ],
      }
    }),
  )
  server.registerTool(
    'get_example',
    {
      title: 'Изучить пример Виииз',
      description:
        'View a rendered reference and its recipe. Use exampleId for palette and basic style. Adapt roles, focus, panels, scales and annotations to actual user data. Never reuse sample facts, sources or coordinates. Check the PNG included with the chart.',
      inputSchema: { clientVersion, id: z.string().max(64), image: z.boolean().optional() },
      annotations,
    },
    versioned(async ({ id, image }) => {
      const entry = examples.find((e) => e.id === id)
      if (!entry)
        return { isError: true, content: [{ type: 'text', text: 'Unknown example. Use search_examples.' }] }
      const { input, ...info } = entry
      const { rows, table, title, source, ...recipe } = input
      const text = JSON.stringify({
        ...info,
        recipe,
        columns: table?.columns,
        sample: (rows ?? table?.rows)?.slice(0, 2),
      })
      const content = [{ type: 'text' as const, text }]
      if (image === false) return { content }
      const data = await readFile('public/examples/' + entry.id + '.png', 'base64')
      return { content: [...content, { type: 'image' as const, mimeType: 'image/png', data }] }
    }),
  )
}
