import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createDefaultChartConfig } from '../src/entities/chart/model/defaultChartConfig'
import { parseProject, serializeProject, type EditorProject } from '../src/features/projects/project'

const fixture = (name: string, title = name): EditorProject => ({
  format: 'viiiz-project', version: 1, name, updatedAt: '2026-10-10T10:00:00Z', step: 'design', multiplesMode: false,
  table: { name: 'Исходные данные', columns: ['date', 'value'], rows: [10, 30, 20].map((value, index) => ({ date: new Date(`2025-0${index + 1}-01T00:00:00Z`), value })) }, types: { date: 'date', value: 'number' },
  config: { ...createDefaultChartConfig(), kind: 'line', xField: 'date', yField: 'value', yFields: ['value'], title, subtitle: '', note: '', source: '' },
})
async function openFile(page: Page, project: EditorProject) {
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'chart.viiiz', mimeType: 'application/json', buffer: Buffer.from(serializeProject(project)) })
  await expect(page.locator('.canvas-paper')).toContainText(project.config.title)
  await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
}
async function library(page: Page) {
  if (!page.url().endsWith('/projects')) {
    if (!await page.locator('.project-menu').evaluate((menu) => (menu as HTMLDetailsElement).open)) await page.locator('.project-menu > summary').click()
    await page.getByRole('button', { name: 'Мои проекты', exact: true }).click()
  }
  await expect(page).toHaveURL(/\/projects$/)
  const dialog = page.getByRole('main', { name: 'Мои проекты', exact: true })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Загружаем проекты…')).toHaveCount(0)
  return dialog
}
async function download(page: Page) {
  if (!await page.locator('.project-menu').evaluate((menu) => (menu as HTMLDetailsElement).open)) await page.locator('.project-menu > summary').click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать проект', exact: true }).click()
  return parseProject(await readFile((await (await pending).path())!, 'utf8'))
}

test('library preserves separate projects, names, copies, previews and deletes only the chosen project', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  test.setTimeout(60_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/editor')
  await openFile(page, fixture('Первый проект', 'График А'))
  let dialog = await library(page)
  await expect(dialog.locator('.saved-project')).toHaveCount(1)
  await expect(dialog.locator('.saved-project img')).toBeVisible()
  await expect.poll(() => dialog.locator('.saved-project img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(320)
  expect(await dialog.locator('.saved-project img').evaluate((image: HTMLImageElement) => {
    const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')!; context.drawImage(image, 0, 0)
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data
    let ink = 0
    for (let index = 0; index < data.length; index += 4) if (data[index + 3] > 0 && Math.min(data[index], data[index + 1], data[index + 2]) < 200) ink++
    return ink
  })).toBeGreaterThan(500)

  await dialog.getByRole('button', { name: 'Действия: Первый проект', exact: true }).click()
  await dialog.getByRole('button', { name: 'Переименовать', exact: true }).click()
  await dialog.getByRole('textbox', { name: 'Название проекта', exact: true }).fill('Рабочий график')
  await dialog.getByRole('button', { name: 'Сохранить название', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Открыть Рабочий график', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Действия: Рабочий график', exact: true }).click()
  await dialog.getByRole('button', { name: 'Дублировать', exact: true }).click()
  await expect(dialog.locator('.saved-project')).toHaveCount(2)
  await dialog.getByRole('button', { name: 'Открыть Рабочий график', exact: true }).click()
  await expect(page.locator('.project-name strong')).toHaveText('Рабочий график')
  const renamed = await download(page)
  expect(renamed.name).toBe('Рабочий график')
  expect(renamed.table.name).toBe('Исходные данные')
  await page.locator('.project-menu > summary').click()
  await page.getByRole('button', { name: 'Новый проект', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Добавьте данные' })).toBeVisible()
  await openFile(page, fixture('Второй проект', 'График Б'))
  dialog = await library(page)
  await expect(dialog.locator('.saved-project')).toHaveCount(3)
  await page.screenshot({ path: 'output/project-library-desktop.png' })
  await dialog.getByRole('button', { name: 'Открыть Рабочий график — копия', exact: true }).click()
  await expect(page.locator('.canvas-paper')).toContainText('График А')
  const copy = await download(page)
  expect(copy.name).toBe('Рабочий график — копия')
  expect(copy.table).toEqual(renamed.table)
  await page.locator('.project-menu > summary').click()
  dialog = await library(page)
  await dialog.getByRole('button', { name: 'Действия: Второй проект', exact: true }).click()
  await dialog.getByRole('button', { name: 'Удалить…', exact: true }).click()
  await dialog.getByRole('button', { name: 'Отмена', exact: true }).click()
  await expect(dialog.locator('.saved-project')).toHaveCount(3)
  await dialog.getByRole('button', { name: 'Действия: Второй проект', exact: true }).click()
  await dialog.getByRole('button', { name: 'Удалить…', exact: true }).click()
  await dialog.getByRole('button', { name: 'Удалить проект', exact: true }).click()
  await expect(dialog.locator('.saved-project')).toHaveCount(2)
  await dialog.getByRole('button', { name: 'Действия: Рабочий график — копия', exact: true }).click()
  await dialog.getByRole('button', { name: 'Удалить…', exact: true }).click()
  await dialog.getByRole('button', { name: 'Удалить проект', exact: true }).click()
  await expect(dialog.locator('.saved-project')).toHaveCount(1)
  await page.goto('/editor')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Добавьте данные' })).toBeVisible()
  dialog = await library(page)
  await dialog.getByRole('button', { name: 'Открыть Рабочий график', exact: true }).click()
  await expect(page.locator('.canvas-paper')).toContainText('График А')
  expect(errors).toEqual([])
})

test('creating a new project flushes the last edit and the library fits mobile with keyboard focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto('/editor')
  await openFile(page, fixture('Мобильный проект'))
  await page.getByRole('tab', { name: 'Текст', exact: true }).click()
  const summary = page.locator('summary').filter({ hasText: /^Заголовок и подзаголовок$/ })
  if (!await summary.locator('..').evaluate((element) => (element as HTMLDetailsElement).open)) await summary.click()
  await page.getByRole('textbox', { name: 'Заголовок', exact: true }).fill('Последняя правка')
  await page.locator('.project-menu > summary').click()
  await page.getByRole('button', { name: 'Новый проект', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Добавьте данные' })).toBeVisible()
  const dialog = await library(page)
  await expect(dialog.locator('.saved-project')).toHaveCount(1)
  await dialog.getByRole('button', { name: 'Действия: Мобильный проект', exact: true }).click()
  const menu = dialog.locator('[popover]:popover-open')
  await expect(menu).toBeVisible()
  const box = (await menu.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(320)
  await page.screenshot({ path: 'output/project-library-mobile.png' })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await expect(menu).not.toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Действия: Мобильный проект', exact: true })).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await dialog.getByRole('button', { name: 'Открыть Мобильный проект', exact: true }).click()
  await expect(page.locator('.canvas-paper')).toContainText('Последняя правка')
})

test('an existing version-one draft migrates to the library without losing its data', async ({ page }) => {
  const legacy = fixture('Старый проект', 'Старый черновик')
  delete legacy.name
  await page.addInitScript((project) => {
    project.table.rows.forEach((row) => { row.date = new Date(row.date as unknown as string) })
    const request = indexedDB.open('viiiz-projects', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('projects')
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      const tx = db.transaction('projects', 'readwrite')
      tx.objectStore('projects').put(project, 'draft')
      tx.oncomplete = () => db.close()
    }
  }, JSON.parse(JSON.stringify(legacy)))
  await page.goto('/editor')
  await expect(page.locator('.canvas-paper')).toContainText('Старый черновик')
  const dialog = await library(page)
  await expect(dialog.locator('.saved-project')).toHaveCount(1)
  await dialog.getByRole('button', { name: 'Открыть Исходные данные', exact: true }).click()
  await expect(page.locator('.canvas-paper')).toContainText('Старый черновик')
  const saved = await download(page)
  expect(saved.table.rows[0].date).toBeInstanceOf(Date)
  expect(saved.config.title).toBe('Старый черновик')
})


test('home header opens the projects page and its empty state starts a new editor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', { name: 'Мои проекты', exact: true }).click()
  await expect(page).toHaveURL(/\/projects$/)
  await expect(page.getByRole('heading', { name: 'Здесь будут ваши графики' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Мои проекты', exact: true })).toHaveAttribute('aria-current', 'page')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Здесь будут ваши графики' })).toBeVisible()
  await page.getByRole('button', { name: 'Новый проект', exact: true }).click()
  await expect(page).toHaveURL(/\/editor$/)
  await expect(page.getByRole('heading', { name: 'Добавьте данные' })).toBeVisible()
})
