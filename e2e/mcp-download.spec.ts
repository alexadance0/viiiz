import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { downloadHtml } from '../src/mcp/download'
import { createChartFile } from '../src/mcp/chart'
import { chartExample } from '../src/mcp/chartTypes'

test('widget verifies and downloads the original project without reserializing', async ({ page }) => {
  const title = 'Май <июнь> & «июль»'
  const original = Buffer.from(createChartFile({ ...chartExample('bubble'), title }))
  const file = { filename: 'chart-abc.viiiz', title, blob: original.toString('base64'), sha256: createHash('sha256').update(original).digest('hex') }
  await page.goto('/editor')
  await page.setContent(downloadHtml)
  const deliver = (viiiz: typeof file) => page.evaluate(data => window.postMessage({
    jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { _meta: { viiiz: data } },
  }, '*'), viiiz)
  const button = page.getByRole('button', { name: 'Скачать .viiiz' })
  await deliver({ ...file, sha256: '0'.repeat(64) })
  await expect(page.getByRole('status')).toContainText('Не удалось проверить')
  await expect(button).toBeDisabled()
  await deliver(file)
  await expect(page.locator('strong')).toHaveText(title)
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  expect(download.suggestedFilename()).toBe(file.filename)
  expect((await readFile(await download.path())).equals(original)).toBe(true)
})
