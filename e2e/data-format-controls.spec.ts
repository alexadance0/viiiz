import { expect, test } from '@playwright/test'

const upload = async (page: import('@playwright/test').Page) => {
  await page.goto('/editor')
  await page.getByRole('navigation', { name: 'Этапы создания графика' }).waitFor()
  if (!await page.getByRole('heading', { name: 'Добавьте данные' }).count()) {
    await page.locator('.project-menu > summary').click()
    await page.getByRole('button', { name: 'Новый проект', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Добавьте данные' })).toBeVisible()
  }
  await page.locator('.upload-card input').setInputFiles({ name: 'formats.csv', mimeType: 'text/csv', buffer: Buffer.from('value,date,flag\n10,31.12.49,да\n20,01.01.50,нет\n30,31.02.24,да') })
  await expect(page.getByRole('heading', { name: 'Проверьте данные' })).toBeVisible()
}

test('column data types use keyboard tabs and keep source values reversible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await upload(page)
  const picker = page.getByRole('tablist', { name: 'Тип данных столбца', exact: true })
  await expect(picker.getByRole('tab')).toHaveCount(4)
  const number = picker.getByRole('tab', { name: 'Число', exact: true })
  await expect(number).toHaveAttribute('aria-selected', 'true')
  await number.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(picker.getByRole('tab', { name: 'Текст', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.column-type-heading strong')).toHaveText('Текст')
  await page.keyboard.press('ArrowRight')
  await expect(number).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.review-table tbody tr').first().locator('td').nth(1)).toHaveText('10')
  await page.locator('.column-inspector').screenshot({ path: 'output/column-type-tabs.png' })
})

for (const width of [1440, 320]) {
  test(`date format shows examples, live results, cancellation and year options at ${width}px`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width, height: 1000 })
    await upload(page)
    await page.locator('th.column-head').filter({ has: page.locator('.column-title strong', { hasText: /^date$/ }) }).click()
    await page.getByRole('tablist', { name: 'Тип данных столбца' }).getByRole('tab', { name: 'Дата', exact: true }).click()
    const trigger = page.locator('.date-format-button')
    const firstDate = page.locator('.review-table tbody tr').first().locator('td').nth(2)
    const before = await firstDate.textContent()
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: 'Формат столбца «date»', exact: true })
    await expect(dialog.getByRole('button', { name: 'DD.MM.YY', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(dialog.getByRole('textbox', { name: 'Маска даты', exact: true })).toHaveValue('DD.MM.YY')
    await expect(dialog.getByRole('status')).toContainText('Распознано 2 из 3')
    await dialog.locator('.date-format-options > summary').click()
    await dialog.getByRole('spinbutton', { name: /Граница двузначного года/ }).fill('30')
    await expect(dialog.locator('.date-format-preview-row').first()).toContainText('31.12.1949')
    await dialog.getByRole('button', { name: 'Отмена', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(firstDate).toHaveText(before!)
    await expect(trigger).toBeFocused()
    await trigger.click()
    await expect(dialog.getByRole('textbox', { name: 'Маска даты', exact: true })).toHaveValue('DD.MM.YY')
    await dialog.locator('.date-format-options > summary').click()
    await dialog.getByRole('spinbutton', { name: /Граница двузначного года/ }).fill('30')
    await dialog.getByRole('combobox', { name: 'Если значение не распознано', exact: true }).selectOption('null')
    await expect(dialog.locator('.date-format-preview-row.failed')).toContainText('Пропуск')
    await dialog.locator('.date-format-preview').scrollIntoViewIfNeeded()
    const box = (await dialog.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    const apply = dialog.getByRole('button', { name: 'Применить к столбцу', exact: true })
    const applyBox = (await apply.boundingBox())!
    expect(applyBox.y + applyBox.height).toBeLessThanOrEqual(1000)
    await dialog.screenshot({ path: `output/date-format-dialog-${width}.png` })
    await apply.click()
    await expect(dialog).toHaveCount(0)
    await expect(firstDate).toHaveText('31.12.1949')
    await expect(page.locator('.review-table tbody tr').nth(2).locator('td').nth(2)).toContainText('пропуск')
    await trigger.click()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })
}

test('data-step navigation is immediately visible and stays outside the scrolling review', async ({ page }) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [width, height] of [[1280, 720], [1440, 900], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height })
    await upload(page)
    const footer = page.locator('.data-step > .step-footer')
    const next = footer.getByRole('button', { name: /Выбрать график/ })
    const back = footer.getByRole('button', { name: /Другой источник/ })
    for (const button of [back, next]) {
      const box = (await button.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.y + box.height).toBeLessThanOrEqual(height)
    }
    expect(await page.evaluate(() => scrollY)).toBe(0)
    const before = await footer.boundingBox()
    const content = page.locator('.data-step-content')
    const contentBox = (await content.boundingBox())!
    expect(contentBox.y + contentBox.height).toBeLessThanOrEqual(before!.y + 1)
    await content.evaluate((element) => { element.scrollTop = element.scrollHeight })
    expect(await footer.boundingBox()).toEqual(before)
    await page.screenshot({ path: `output/data-step-footer-${width}.png` })
    await next.click()
    await expect(page.locator('.chart-choice-grid:visible').first()).toBeVisible()
  }
})
