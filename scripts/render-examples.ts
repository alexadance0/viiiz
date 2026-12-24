import { writeFileSync, mkdirSync } from 'node:fs'
import { examples } from '../src/mcp/library/catalog'
import { chartInput, createChartFile } from '../src/mcp/chart'
import { renderChart } from '../src/mcp/render'
import { z } from 'zod'
mkdirSync('public/examples', { recursive: true })
for (const { id, input } of examples) {
  if (process.argv.length > 2 && !process.argv.includes(id)) continue
  try {
    const file = createChartFile(z.strictObject(chartInput).parse(input))
    const { image: png } = await renderChart(file)
    if (!png) throw Error('Missing chart preview')
    writeFileSync('public/examples/' + id + '.png', Buffer.from(png, 'base64'))
    writeFileSync('public/examples/' + id + '.viiiz', file + '\n')
    console.log(id)
  } catch (e) {
    console.error(id, String(e).slice(0, 300))
    process.exitCode = 1
  }
}
