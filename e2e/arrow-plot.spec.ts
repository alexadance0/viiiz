import { expect, test } from '@playwright/test'

test('arrow plot hides endpoint labels and repositions them when the orientation changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({
    name: 'comparison.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Категория,До,После\nРост,13,27\nПадение,46,32\nБез изменений,37,37'),
  })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Arrow Plot', exact: true }).click()
  await page.getByRole('combobox', { name: 'Начальное значение', exact: true }).selectOption('До')
  await page.getByRole('combobox', { name: 'Конечное значение', exact: true }).selectOption('После')
  await page.getByRole('button', { name: 'Настроить оформление' }).click()

  const canvas = page.locator('.chart-canvas-shell')
  const variant = page.locator('.line-variant-settings')
  await variant.locator('summary').click()
  const labels = page.locator('.value-label-settings')
  await labels.locator('summary').click()
  const startToggle = labels.getByRole('checkbox', { name: 'Показывать начальное значение', exact: true })
  const endToggle = labels.getByRole('checkbox', { name: 'Показывать конечное значение', exact: true })
  const start = canvas.locator('svg text').filter({ hasText: /^13$/ })
  const end = canvas.locator('svg text').filter({ hasText: /^27$/ })
  if (!await startToggle.isChecked()) await startToggle.press('Space')
  if (!await endToggle.isChecked()) await endToggle.press('Space')
  await expect(start).toBeVisible()
  await expect(end).toBeVisible()
  await startToggle.press('Space')
  await expect(start).toHaveCount(0)
  await expect(end).toBeVisible()
  await startToggle.press('Space')
  await expect(start).toBeVisible()
  await endToggle.press('Space')
  await expect(end).toHaveCount(0)
  await endToggle.press('Space')
  await expect(end).toBeVisible()

  const anchors = () => Promise.all([start.getAttribute('text-anchor'), end.getAttribute('text-anchor')])
  await expect.poll(anchors).toEqual(['end', 'start'])
  await variant.locator('summary').click()
  await variant.getByRole('combobox', { name: 'Ориентация' }).selectOption('vertical')
  await expect.poll(anchors).toEqual(['middle', 'middle'])
  await expect(start).toBeVisible()
  await expect(end).toBeVisible()
})
