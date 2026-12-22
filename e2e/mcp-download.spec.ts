import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { downloadHtml } from '../src/mcp/download'
import { createChartFile } from '../src/mcp/chart'
import { chartExample } from '../src/mcp/chartTypes'

test.beforeAll(() => { execFileSync(process.execPath, ['scripts/build-mcp-preview.mjs']) })

test('widget verifies and downloads the original project without reserializing', async ({ page }) => {
  const title = 'Май <июнь> & «июль»'
  const original = Buffer.from(createChartFile({ ...chartExample('bubble'), title }))
  const file = { filename: 'chart-abc.viiiz', title, blob: original.toString('base64'), sha256: createHash('sha256').update(original).digest('hex') }
  await page.setViewportSize({ width: 650, height: 660 })
  await page.route('**/mcp-preview/*', route => route.fulfill({ path: 'dist/mcp-preview/' + route.request().url().split('/').pop() }))
  await page.route('**/widget', route => route.fulfill({ contentType: 'text/html', body: downloadHtml }))
  await page.goto('/widget')
  const deliver = (viiiz: typeof file) => page.evaluate(data => window.postMessage({
    jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { _meta: { viiiz: data } },
  }, '*'), viiiz)
  const button = page.getByRole('button', { name: 'Скачать .viiiz' })
  await deliver({ ...file, sha256: '0'.repeat(64) })
  await expect(page.getByRole('status')).toContainText('Не удалось проверить')
  await expect(button).toBeDisabled()
  await deliver(file)
  await expect(page.getByRole('img', { name: title })).toHaveAttribute('aria-busy', 'false')
  await expect(page.locator('.chart-canvas svg').first()).toBeVisible()
  await expect(page.locator('#preview')).toContainText(title)
  await page.locator('body').screenshot({ path: 'test-results/widget.png' })
  await page.setViewportSize({ width: 320, height: 640 })
  await expect.poll(() => page.evaluate(() => document.body.scrollWidth)).toBe(320)
  await page.locator('body').screenshot({ path: 'test-results/mobile.png' })
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  expect(download.suggestedFilename()).toBe(file.filename)
  expect((await readFile(await download.path())).equals(original)).toBe(true)
})
