import { expect, test } from '@playwright/test'

test('a series follows the pointer across several rows and commits only on release', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 })
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'series.csv', mimeType: 'text/csv', buffer: Buffer.from('Месяц,A,B,C,D,E,F,G\nЯнварь,10,20,30,40,50,60,70\nФевраль,20,30,40,50,60,70,80') })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: /^Столбцы$/ }).click()
  for (const name of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) {
    const checkbox = page.getByRole('checkbox', { name, exact: true })
    if (!await checkbox.isChecked()) await checkbox.press('Space')
  }
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  const list = page.locator('.ordered-series-list')
  const names = list.locator('.series-name-button span')
  const canvas = page.locator('.chart-canvas-shell')
  await expect(names).toHaveText(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const revision = await canvas.getAttribute('data-render-revision')
  const row = list.locator('[data-series-name="A"]')
  const start = (await row.locator('.series-name-button').boundingBox())!
  const end = (await list.locator('[data-series-name="G"]').boundingBox())!
  const x = start.x + start.width / 2, y = start.y + start.height / 2, targetY = end.y + end.height * .8
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, targetY, { steps: 60 })
  await expect(names).toHaveText(['B', 'C', 'D', 'E', 'F', 'G', 'A'])
  await expect.poll(async () => { const box = (await row.boundingBox())!; return Math.abs(box.y + box.height / 2 - targetY) }).toBeLessThan(8)
  await expect(canvas).toHaveAttribute('data-render-revision', revision!)
  await page.mouse.move(x, y, { steps: 60 })
  await expect(names).toHaveText(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
  await page.mouse.up()
  await expect(canvas).toHaveAttribute('data-render-revision', revision!)
  await expect(page.locator('.series-editor')).toHaveCount(0)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, targetY, { steps: 60 })
  await page.mouse.up()
  await expect(names).toHaveText(['B', 'C', 'D', 'E', 'F', 'G', 'A'])
  await expect.poll(() => canvas.getAttribute('data-render-revision')).not.toBe(revision)
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect(names).toHaveText(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
  await page.setViewportSize({ width: 1440, height: 600 })
  await row.locator('.series-name-button').scrollIntoViewIfNeeded()
  const handle = (await row.locator('.series-name-button').boundingBox())!
  const inspector = page.locator('.settings-panel')
  const panel = (await inspector.boundingBox())!
  const beforeScroll = await inspector.evaluate(el => el.scrollTop)
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  const edge = Math.min(600, panel.y + panel.height) - 12
  await page.mouse.move(handle.x + handle.width / 2, edge, { steps: 25 })
  for (let i = 0; i < 24; i++) await page.mouse.move(handle.x + handle.width / 2, edge - i % 2 * 4, { steps: 2 })
  await expect.poll(() => inspector.evaluate(el => el.scrollTop)).toBeGreaterThan(beforeScroll)
  await expect(names).toHaveText(['B', 'C', 'D', 'E', 'F', 'G', 'A'])
  await page.mouse.up()
})
