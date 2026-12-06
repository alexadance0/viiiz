import { expect, test } from '@playwright/test'

test('project actions open over a long list at the current scroll position', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  await page.goto('/projects')
  await expect(page.getByRole('heading', { name: 'Здесь будут ваши графики' })).toBeVisible()
  await page.evaluate(async () => {
    const { createDefaultChartConfig } = await import('/src/entities/chart/model/defaultChartConfig')
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('viiiz-projects', 2)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['library', 'projects'], 'readwrite')
      const library = tx.objectStore('library')
      for (let index = 1; index <= 20; index++) {
        const updatedAt = new Date(Date.UTC(2026, 0, 21 - index)).toISOString()
        library.put({ id: `project-${index}`, name: `Проект ${index}`, updatedAt, createdAt: updatedAt, rows: 3, kind: 'line' })
        if (index === 19) {
          tx.objectStore('projects').put({
            format: 'viiiz-project', version: 1, name: 'Проект 19', updatedAt, step: 'data', multiplesMode: false,
            table: { name: 'Данные', columns: ['value'], rows: [{ value: 1 }, { value: 2 }, { value: 3 }] },
            types: { value: 'number' }, config: { ...createDefaultChartConfig(), yField: 'value', yFields: ['value'] },
          }, 'project:project-19')
        }
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  })
  await page.reload()
  const rows = page.locator('.saved-project')
  await expect(rows).toHaveCount(20)
  const lastMenu = page.getByRole('button', { name: 'Действия: Проект 20', exact: true })
  await lastMenu.click()
  const scrollBefore = await page.evaluate(() => scrollY)
  expect(scrollBefore).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Удалить', exact: true }).click()

  const confirmation = page.getByRole('dialog', { name: 'Удалить «Проект 20»?' })
  await expect(confirmation).toBeInViewport()
  await expect(confirmation.getByRole('button', { name: 'Отмена' })).toBeFocused()
  await expect(rows).toHaveCount(20)
  expect(await page.evaluate(() => scrollY)).toBe(scrollBefore)
  await page.keyboard.press('Escape')
  await expect(confirmation).toBeHidden()
  await expect(lastMenu).toBeFocused()
  expect(await page.evaluate(() => scrollY)).toBe(scrollBefore)

  await lastMenu.click()
  await page.getByRole('button', { name: 'Удалить', exact: true }).click()
  await confirmation.getByRole('button', { name: 'Удалить проект' }).click()
  await expect(confirmation).toBeHidden()
  await expect(rows).toHaveCount(19)
  await expect(lastMenu).toHaveCount(0)

  const renameMenu = page.getByRole('button', { name: 'Действия: Проект 19', exact: true })
  await renameMenu.click()
  const renameScroll = await page.evaluate(() => scrollY)
  expect(renameScroll).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Переименовать', exact: true }).click()
  const renameDialog = page.getByRole('dialog', { name: 'Переименовать проект' })
  const input = renameDialog.getByRole('textbox', { name: 'Название проекта' })
  await expect(renameDialog.getByRole('heading')).toHaveCSS('font-size', '18px')
  await expect(input).toHaveCSS('font-weight', '400')
  await expect(input.locator('..')).toHaveCSS('font-weight', '500')
  await expect(input.locator('..')).toHaveCSS('row-gap', '7px')
  await expect(renameDialog).toBeInViewport()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('Проект 19')
  await expect(rows).toHaveCount(19)
  expect(await page.evaluate(() => scrollY)).toBe(renameScroll)
  await page.keyboard.press('Escape')
  await expect(renameMenu).toBeFocused()
  expect(await page.evaluate(() => scrollY)).toBe(renameScroll)

  await renameMenu.click()
  await page.getByRole('button', { name: 'Переименовать', exact: true }).click()
  await input.fill('Новое название')
  await input.press('Enter')
  await expect(renameDialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Открыть Новое название' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Открыть Новое название' })).toBeVisible()
})
