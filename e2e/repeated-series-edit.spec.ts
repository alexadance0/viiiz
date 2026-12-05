import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('edits linked line appearance from line and bar copies, with undo, reload and export', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  const file = await page.evaluate(async () => {
    const { createDefaultChartConfig } = await import('/src/entities/chart/model/defaultChartConfig.ts')
    const { serializeProject } = await import('/src/features/projects/project.ts')
    const { createDataSource } = await import('/src/core/dataSources.ts')
    const table = { name: 'benchmark.csv', columns: ['year', 'benchmark'], rows: [2021, 2022, 2023].map((year, index) => ({ year: new Date(year, 0, 1), benchmark: 20 + index * 10 })) }
    const extra = createDataSource({ name: 'local.csv', columns: ['period', 'local'], rows: [2021, 2022, 2023].map((year, index) => ({ period: new Date(year, 0, 1), local: 100 + index * 20 })) }, { period: 'date', local: 'number' }, table, 'local')
    const base = { ...createDefaultChartConfig(), kind: 'line' as const, xField: 'year', yField: 'benchmark', yFields: ['benchmark'], showLegend: false, subtitle: '', note: '', source: '', titleText: { ...createDefaultChartConfig().titleText, size: 22 } }
    const owner = { ...base, title: 'Исходный ряд', dataSourceIds: ['primary'], seriesStyles: { benchmark: { repeatInPanels: true, color: '#36a476' } } }
    const destination = { ...base, dataSourceIds: ['local'], xField: extra.fields.period, yField: extra.fields.local, yFields: [extra.fields.local], title: 'Копия на линии' }
    return serializeProject({ format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), table: { ...table, sources: [extra] }, types: { year: 'date', benchmark: 'number' }, step: 'design', multiplesMode: true,
      config: { ...base, title: 'Общее оформление ряда', canvasWidth: 1400, canvasHeight: 650, multiples: { columns: 3, rows: 1, gap: 24, panels: [{ id: 'owner', config: owner }, { id: 'line', config: destination }, { id: 'bar', config: { ...destination, title: 'Копия на столбцах', kind: 'bar' } }] } } })
  })
  await expect(page.getByLabel('Открыть файл проекта', { exact: true })).toBeEnabled()
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'linked.viiiz', mimeType: 'application/json', buffer: Buffer.from(file) })
  const charts = page.locator('.multiples-cell .chart-canvas-shell')
  await expect(charts).toHaveCount(3)
  const editor = page.locator('.series-editor')
  const selectCopy = async (index: number, color: string) => {
    await page.locator('.multiples-panel-name').nth(index).click()
    const point = await charts.nth(index).locator(`svg path[stroke="${color}" i]`).evaluateAll((paths) => {
      const line = paths.find((path) => (path as SVGPathElement).getTotalLength() > 100) as SVGPathElement
      const point = line.getPointAtLength(line.getTotalLength() / 2)
      const pixel = new DOMPoint(point.x, point.y).matrixTransform(line.getScreenCTM()!)
      return { x: pixel.x, y: pixel.y }
    })
    await page.mouse.click(point.x, point.y)
    const repeatedRow = page.locator('.repeated-series-settings [data-series-name]').filter({ has: page.getByRole('button', { name: 'benchmark', exact: true }) })
    await expect(repeatedRow.getByRole('button', { name: 'benchmark', exact: true })).toHaveAttribute('aria-expanded', 'true')
    await expect(repeatedRow.locator('.series-editor')).toBeVisible()
    await expect(editor).toContainText('Оформление связано с исходным рядом и всеми его копиями')
  }
  const expectStroke = async (color: string, width: string, dashed = false) => {
    for (let index = 0; index < 3; index++) await expect.poll(async () => charts.nth(index).locator(`svg path[stroke="${color}" i]`).evaluateAll((paths, expected) => paths.some((path) => (path as SVGPathElement).getTotalLength() > 100 && path.getAttribute('stroke-width') === expected.width && Boolean(path.getAttribute('stroke-dasharray')) === expected.dashed), { width, dashed })).toBe(true)
  }
  await selectCopy(1, '#36a476')
  const width = editor.getByRole('spinbutton', { name: 'Толщина линии, px', exact: true })
  await width.fill('6'); await width.press('Tab')
  await expectStroke('#36a476', '6')
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expectStroke('#36a476', '3')
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expectStroke('#36a476', '6')
  await editor.getByRole('group', { name: 'Тип линии', exact: true }).getByRole('radio', { name: 'Пунктирная' }).check()
  await expectStroke('#36a476', '6', true)
  await selectCopy(2, '#36a476')
  await editor.getByRole('button', { name: 'Выбрать цвет', exact: true }).first().click()
  await page.getByRole('button', { name: 'Цвет #1923e3', exact: true }).click()
  await page.keyboard.press('Escape')
  await expectStroke('#1923e3', '6', true)
  await editor.getByRole('checkbox', { name: 'Показывать маркеры', exact: true }).press('Space')
  await editor.getByRole('group', { name: 'Форма', exact: true }).getByRole('radio', { name: 'Ромб', exact: true }).check()
  await page.screenshot({ path: '/tmp/viiiz-linked-reference-editor.png', fullPage: true })
  await expect(page.locator('.project-name small')).toContainText('Сохранено в браузере')
  await page.reload()
  await expectStroke('#1923e3', '6', true)
  await page.locator('.multiples-panel-name').nth(1).click()
  const repeated = page.locator('.repeated-series-settings')
  const repeatedRow = repeated.getByRole('button', { name: 'benchmark', exact: true })
  if (!await repeatedRow.isVisible()) await repeated.locator(':scope > summary').click()
  await repeatedRow.click()
  await expect(editor.getByRole('group', { name: 'Форма', exact: true }).getByRole('radio', { name: 'Ромб', exact: true })).toBeChecked()
  await page.locator('.export-menu > summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG', exact: true }).click()
  const svg = await readFile((await (await download).path())!, 'utf8')
  expect(svg.toLowerCase()).toContain('#1923e3')
  expect(svg).toContain('stroke-width="6"')
  expect(errors).toEqual([])
})
