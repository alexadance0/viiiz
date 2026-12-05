import { expect, test } from '@playwright/test'

test('text drag previews locally, retains its glyphs, cancels and undoes one long gesture', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/editor')
  await page.getByRole('button', { name: 'Временной ряд', exact: true }).click()
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  await page.getByRole('tab', { name: 'Аннотации и акценты', exact: true }).click()
  await page.getByRole('button', { name: 'Текст', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить в центр', exact: true }).click()
  await page.getByRole('textbox', { name: 'Текст аннотации', exact: true }).fill('Плавное перемещение')
  await expect(page.getByText('Положение и размер', { exact: true })).toHaveCount(0)
  const annotation = page.locator('.canvas-annotation.selected')
  const chart = page.locator('.chart-canvas-shell').first()
  const position = () => annotation.evaluate((element: HTMLElement) => {
    const offset = new DOMMatrix(element.style.transform || undefined)
    return [parseFloat(element.style.left) + offset.m41, parseFloat(element.style.top) + offset.m42]
  })
  await expect(chart).toHaveAttribute('data-render-status', 'settled')
  await expect(page.locator('.project-name')).toContainText('Сохранено в браузере')
  const original = await position()
  const revision = await chart.getAttribute('data-render-revision')
  const glyphs = (await annotation.locator('.annotation-halo svg').elementHandle())!
  const box = (await annotation.getByRole('button', { name: 'Переместить аннотацию' }).boundingBox())!
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.keyboard.down('Shift')
  await page.mouse.move(start.x, start.y); await page.mouse.down()
  await page.mouse.move(start.x + 35, start.y + 20, { steps: 6 })
  await expect.poll(position).not.toEqual(original)
  await expect(chart).toHaveAttribute('data-render-revision', revision!)
  expect(await glyphs.evaluate((element) => element.isConnected)).toBe(true)
  await page.keyboard.press('Escape'); await page.mouse.up()
  await expect.poll(position).toEqual(original)
  await page.mouse.move(start.x, start.y); await page.mouse.down()
  await page.mouse.move(start.x + 35, start.y + 20, { steps: 6 })
  // Cross the history coalescing window while keeping the pointer pressed.
  await page.waitForTimeout(450)
  await page.mouse.move(start.x + 70, start.y + 40, { steps: 6 })
  await page.mouse.up(); await page.keyboard.up('Shift')
  await expect.poll(position).not.toEqual(original)
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect.poll(position).toEqual(original)
})
