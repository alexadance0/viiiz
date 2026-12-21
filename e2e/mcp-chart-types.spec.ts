import { expect, test } from '@playwright/test'
import { createChartFile } from '../src/mcp/chart'
import { chartExample } from '../src/mcp/chartTypes'
import { createKinds } from '../src/mcp/settings'

test('all MCP examples open in the editor with the requested renderer', async ({ page }) => {
  test.setTimeout(240_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/editor')
  const input = page.getByLabel('Открыть файл проекта', { exact: true })
  const canvas = page.locator('.chart-canvas-shell').first()
  for (const kind of createKinds.options) {
    await test.step(kind, async () => {
      const file = createChartFile(chartExample(kind))
      await input.setInputFiles({ name: kind + '.viiiz', mimeType: 'application/json', buffer: Buffer.from(file) })
      await expect(canvas, kind).toHaveAttribute('data-chart-kind', kind)
      await expect(canvas, kind).toHaveAttribute('data-render-status', 'settled')
      expect(errors, kind).toEqual([])
    })
  }
})
