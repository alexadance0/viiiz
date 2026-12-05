import { expect, test } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'

const sheet = (values: string[]) => `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${values.map((value, index) => {
  const row = index + 1
  return `<row r="${row}"><c r="A${row}" t="inlineStr"><is><t>${value}</t></is></c>${index ? `<c r="B${row}"><v>${index * 10}</v></c>` : '<c r="B1" t="inlineStr"><is><t>Сумма</t></is></c>'}</row>`
}).join('')}</sheetData></worksheet>`

const workbook = Buffer.from(zipSync(Object.fromEntries(Object.entries({
  'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Первый" sheetId="1" r:id="rId1"/><sheet name="Второй" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml': sheet(['Месяц', 'Январь', 'Февраль']),
  'xl/worksheets/sheet2.xml': sheet(['Город', 'Тула', 'Омск']),
}).map(([path, content]) => [path, strToU8(content)]))))

test('switches workbook sheets in the same project and confirms replacing edits', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'Книга.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: workbook })
  const dialog = page.getByRole('dialog', { name: 'Выберите лист' })
  await dialog.getByRole('button', { name: /^Первый/ }).click()
  await expect(page.locator('.review-table')).toContainText('Январь')
  await page.locator('.review-table tbody td').getByText('Январь', { exact: true }).dblclick()
  await page.getByRole('textbox', { name: 'Изменить Месяц, строка 2' }).fill('Март')
  await page.getByRole('textbox', { name: 'Изменить Месяц, строка 2' }).press('Enter')
  await page.getByRole('button', { name: 'Сменить лист', exact: true }).click()
  await expect(dialog.getByRole('button', { name: /^Первый/ })).toHaveAttribute('aria-current', 'true')
  await dialog.getByRole('button', { name: /^Второй/ }).click()
  await expect(dialog.getByRole('status')).toContainText('Правки данных')
  await dialog.getByRole('button', { name: 'Отмена' }).click()
  await expect(page.locator('.review-table')).toContainText('Март')
  await page.getByRole('button', { name: 'Сменить лист', exact: true }).click()
  await dialog.getByRole('button', { name: /^Второй/ }).click()
  await dialog.getByRole('button', { name: 'Сменить лист' }).click()
  await expect(page.locator('.review-table')).toContainText('Тула')
  await page.getByRole('button', { name: 'Сменить лист', exact: true }).click()
  await dialog.getByRole('button', { name: /^Первый/ }).click()
  await expect(page.locator('.review-table')).toContainText('Январь')
  await page.locator('.project-menu > summary').click()
  await page.getByRole('button', { name: 'Мои проекты', exact: true }).click()
  await expect(page.locator('.saved-project')).toHaveCount(1)
})

test('builds from checked rows and columns and keeps the selection editable', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'selection.csv', mimeType: 'text/csv', buffer: Buffer.from('Отдел;Месяц;Расходы;Выручка\nА;Январь;3;30\nА;Февраль;8;80\nБ;Март;11;110\nБ;Апрель;21;210') })
  const row = (index: number) => page.getByRole('checkbox', { name: `Выбрать строку ${index + 1}`, exact: true })
  const column = (name: string) => page.getByRole('checkbox', { name: `Выбрать столбец ${name}`, exact: true })
  await row(3).press('Space')
  await row(1).press('Space')
  await column('Выручка').press('Space')
  await column('Месяц').press('Space')
  await page.getByRole('button', { name: 'Построить по выбранному' }).click()
  const chart = page.locator('.canvas-paper')
  await expect(chart).toContainText('Январь')
  await expect(chart).toContainText('Март')
  await expect(chart).not.toContainText('Февраль')
  await expect(chart).not.toContainText('Апрель')
  await expect(page.locator('.chart-picker').getByText('Расходы', { exact: true })).toHaveCount(0)
  await expect(page.locator('.project-name')).toContainText('Сохранено в браузере')
  await page.reload()
  await expect(chart).toContainText('Январь')
  await expect(chart).not.toContainText('Февраль')
  await page.getByRole('button', { name: 'Проверка данных', exact: true }).click()
  await expect(row(1)).toBeChecked()
  await expect(row(3)).toBeChecked()
  await expect(column('Выручка')).toBeChecked()
  await expect(page.locator('.review-table')).toContainText('Февраль')
  await expect(page.locator('.review-table')).toContainText('Расходы')
  await row(1).press('Space')
  await row(2).press('Space')
  await page.getByRole('button', { name: 'Построить по выбранному' }).click()
  await expect(chart).toContainText('Февраль')
  await expect(chart).not.toContainText('Январь')
  await page.getByRole('button', { name: 'Проверка данных', exact: true }).click()
  await page.getByRole('button', { name: 'Снять отметки', exact: true }).click()
  await expect(row(2)).not.toBeChecked()
  await expect(column('Выручка')).not.toBeChecked()
  await expect(page.getByRole('button', { name: 'Выбрать график' })).toBeVisible()
})
