import { test, expect } from '@playwright/test'

test('gallery shows only editor links and opens an editable composition that survives reload', async ({ page }) => {
  await page.goto('/gallery')
  await expect(page.locator('.example-card')).toHaveCount(25)
  await expect(page.locator('.example-filters, .example-card a[download]')).toHaveCount(0)
  await expect(page.locator('.example-card footer')).toHaveText(Array(25).fill('Открыть в редакторе'))
  await page
    .locator('.example-art img')
    .first()
    .evaluate((img: HTMLImageElement) => img.decode())
  await page.screenshot({ path: 'test-results/examples.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.locator('.example-card').filter({ has: page.locator('a[href="/editor?example=markets"]') }).locator('.example-art').click()
  const modal = page.getByRole('dialog')
  await expect(modal).toHaveText('Открыть в редакторе')
  await expect(modal.locator('a[download]')).toHaveCount(0)
  await expect(modal.getByRole('link', { name: /Открыть в редакторе/ })).toBeInViewport()
  await page.setViewportSize({ width: 1280, height: 850 })
  await modal.getByRole('link', { name: /Открыть в редакторе/ }).click()
  await expect(page).toHaveURL(/\/editor$/)
  const panels = page.locator('.stage .multiples-cell.filled')
  await expect(panels).toHaveCount(4)
  await page.reload()
  await expect(panels).toHaveCount(4)
})

test('gallery projects all render in the editor', async ({ page }) => {
  test.setTimeout(150000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/gallery')
  const links = page.locator('.example-card a[href^="/editor"]')
  await expect(links).toHaveCount(25)
  for (const url of await links.evaluateAll(nodes => nodes.map(node => (node as HTMLAnchorElement).href))) {
    await test.step(url, async () => {
      await page.goto(url)
      await expect(page).toHaveURL(/\/editor$/)
      await expect(page.locator('.stage .chart-canvas-shell').first()).toHaveAttribute('data-render-status', 'settled')
    })
  }
  expect(errors).toEqual([])
})
