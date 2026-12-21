import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function open(page: Page, kind = 'Столбцы') {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'text.csv', mimeType: 'text/csv', buffer: Buffer.from('Категория,Продажи,План\nАльфа,20,25\nБета,35,30\nГамма,50,45') })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  if (kind !== 'Столбцы') await page.getByRole('button', { name: kind, exact: true }).click()
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  await expect(page.locator('.chart-canvas-shell').first()).toHaveAttribute('data-render-status', 'settled')
}
const inspector = (page: Page) => page.locator('.canvas-text-inspector')

test('a new text highlight starts at 20 percent opacity and keeps an edited opacity', async ({ page }) => {
  await open(page)
  await page.locator('.chart-canvas svg text').getByText('Заголовок графика', { exact: true }).click()
  await page.keyboard.insertText('Текст с фоном')
  const edit = page.locator('.canvas-rich-text-content')
  const toolbar = page.getByRole('toolbar', { name: 'Форматирование фрагмента' })
  const highlight = toolbar.getByRole('button', { name: 'Фон текста', exact: true })
  const alpha = page.getByRole('slider', { name: 'Фон текста: прозрачность', exact: true })
  await highlight.click()
  await expect(alpha).toHaveValue('0.2')
  await page.keyboard.press('Escape')
  await expect(edit.locator('[style*="background-color"]')).toHaveCount(0)
  await highlight.click()
  await page.getByRole('button', { name: 'Цвет #36a476', exact: true }).click()
  const marked = edit.locator('[style*="background-color"]').first()
  await expect(marked).toHaveCSS('background-color', 'rgba(54, 164, 118, 0.2)')
  await alpha.press('ArrowRight')
  await alpha.press('Tab')
  await expect(marked).not.toHaveCSS('background-color', 'rgba(54, 164, 118, 0.2)')
  const changedOpacity = await alpha.inputValue()
  await page.keyboard.press('Escape')
  await highlight.click()
  await expect(alpha).toHaveValue(changedOpacity)
})

test('starter chart text clears and receives typing on the first click', async ({ page }) => {
  await open(page)
  const canvas = page.locator('.chart-canvas-shell')
  const edit = canvas.locator('.canvas-rich-text-content')
  const title = canvas.locator('.chart-canvas svg text').getByText('Заголовок графика', { exact: true })
  await title.click()
  await expect(edit).toBeEmpty()
  await page.getByRole('button', { name: 'Снять выделение', exact: true }).click()
  await expect(title).toBeVisible()
  for (const [starter, replacement] of [
    ['Заголовок графика', 'Продажи по периодам'],
    ['Подзаголовок графика', 'В тысячах'],
    ['Комментарий к графику', 'Предварительные данные'],
    ['Источник: данные пользователя', 'Источник: отчёт'],
  ]) {
    await canvas.locator('.chart-canvas svg text').getByText(starter, { exact: true }).click()
    await expect(edit).toBeFocused()
    await expect(edit).toBeEmpty()
    await page.keyboard.insertText(replacement)
    await expect(edit).toHaveText(replacement)
  }
  await canvas.locator('.canvas-rich-text-display').getByText('Продажи по периодам', { exact: true }).click()
  await expect(edit).toHaveText('Продажи по периодам')
})

test('one click edits category text and appearance with shared history and clean SVG', async ({ page }) => {
  await open(page)
  await page.locator('.chart-canvas svg text').filter({ hasText: /^Альфа$/ }).click({ force: true })
  const edit = inspector(page)
  await expect(edit).toBeVisible()
  await edit.getByRole('button', { name: 'Эта подпись', exact: true }).click()
  await edit.getByRole('textbox', { name: 'Текст подписи на холсте', exact: true }).fill('Первый квартал')
  await edit.getByRole('spinbutton', { name: 'Размер, px', exact: true }).fill('23')
  await edit.getByRole('spinbutton', { name: 'Размер, px', exact: true }).press('Tab')
  await expect(page.locator('.chart-canvas svg text').filter({ hasText: /^Первый квартал$/ })).toBeVisible()
  await edit.getByRole('button', { name: 'Жирный', exact: true }).click()
  await expect(page.locator('.chart-canvas svg text').filter({ hasText: /^Первый квартал$/ })).toHaveCSS('font-weight', '700')
  await expect(page.locator('.chart-canvas svg text').filter({ hasText: /^Бета$/ })).toHaveCSS('font-weight', '400')
  const menu = (await edit.boundingBox())!, selected = (await page.locator('.canvas-text-selection').boundingBox())!
  expect(menu.x >= selected.x + selected.width || menu.x + menu.width <= selected.x || menu.y >= selected.y + selected.height || menu.y + menu.height <= selected.y).toBe(true)
  await page.screenshot({ path: '/tmp/viiiz-canvas-text-inspector.png', fullPage: true })
  await edit.getByRole('button', { name: 'Закрыть редактирование подписи' }).click()
  await expect(edit).toHaveCount(0)
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await page.locator('.export-menu > summary').click()
  await expect(page.locator('.chart-canvas-shell').first()).toHaveAttribute('data-render-status', 'settled')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG' }).click()
  const svg = await readFile((await (await download).path())!, 'utf8')
  expect(svg).toContain('Первый квартал')
  expect(svg).not.toContain('canvas-text-inspector')
  const exported = await page.evaluate((svg) => [...new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll('text')].filter((element) => element.textContent === 'Первый квартал').map((element) => element.getAttribute('font-weight') ?? element.getAttribute('style')), svg)
  expect(exported.some((style) => style?.includes('700'))).toBe(true)
})

test('legend clicks retain every series and style just one entry', async ({ page }) => {
  await fixture(page, 'bar', { showLegend: true, showDirectLabels: false, legendLabelColorByCategory: true })
  const svg = page.locator('#chart-audit-host .chart-canvas svg')
  const paths = await svg.locator('path').count()
  const label = svg.locator('text').filter({ hasText: /^Значение$/ }).first()
  await label.click()
  await expect(inspector(page).getByRole('button', { name: 'Вся легенда', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.canvas-text-selection')).toHaveCount(2)
  await inspector(page).getByRole('button', { name: 'Эта подпись', exact: true }).click()
  await expect(page.locator('.canvas-text-selection')).toHaveCount(1)
  await inspector(page).getByRole('button', { name: 'Жирный', exact: true }).click()
  await expect(label).toHaveCSS('font-weight', '700')
  await expect(svg.locator('text').filter({ hasText: /^Другой$/ }).first()).toHaveCSS('font-weight', '400')
  await expect(svg.locator('path')).toHaveCount(paths)
  await inspector(page).getByRole('button', { name: 'Закрыть редактирование подписи' }).click()
  await label.click()
  await expect(inspector(page).getByRole('button', { name: 'Вся легенда', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.canvas-text-selection')).toHaveCount(2)
  await inspector(page).getByRole('button', { name: 'Эта подпись', exact: true }).click()
  await expect(page.locator('.canvas-text-selection')).toHaveCount(1)
  await expect(svg.locator('path')).toHaveCount(paths)
  const underline = (await page.locator('.canvas-text-selection').boundingBox())!
  const text = (await label.boundingBox())!
  expect(underline.height).toBe(1)
  expect(underline.y).toBeGreaterThan(text.y + text.height)
  await expect(inspector(page).getByRole('button', { name: 'Жирный', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await inspector(page).getByRole('button', { name: 'Вся легенда', exact: true }).click()
  await inspector(page).getByRole('button', { name: 'Курсив', exact: true }).click()
  const other = svg.locator('text').filter({ hasText: /^Другой$/ }).first()
  await expect(other).toHaveCSS('font-style', 'italic')
  await expect(label).toHaveCSS('font-weight', '700')
  const changeColor = async (color: string) => {
    await inspector(page).getByRole('button', { name: 'Выбрать цвет', exact: true }).click()
    await page.getByRole('button', { name: `Цвет ${color}`, exact: true }).click()
    await page.keyboard.press('Escape')
  }
  await changeColor('#1923e3')
  await expect(label).toHaveCSS('fill', 'rgb(25, 35, 227)')
  await expect(other).toHaveCSS('fill', 'rgb(25, 35, 227)')
  await label.click()
  await expect(inspector(page).getByRole('button', { name: 'Вся легенда', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.canvas-text-selection')).toHaveCount(2)
  await inspector(page).getByRole('button', { name: 'Эта подпись', exact: true }).click()
  await expect(page.locator('.canvas-text-selection')).toHaveCount(1)
  await changeColor('#36a476')
  await expect(label).toHaveCSS('fill', 'rgb(54, 164, 118)')
  await expect(other).toHaveCSS('fill', 'rgb(25, 35, 227)')
})

test('legend item opens the same editor and renames without changing source data', async ({ page }) => {
  await open(page, 'Линия')
  await page.locator('.legend-settings > summary').click()
  await page.getByRole('tab', { name: 'Обычная', exact: true }).click()
  const sales = page.locator('.chart-canvas svg text').filter({ hasText: /^Продажи$/ })
  const markerAspect = () => sales.evaluate((label) => {
    let preceding = label.previousElementSibling
    while (preceding?.getAttribute('fill') === 'none') preceding = preceding.previousElementSibling
    const marker = preceding as SVGGraphicsElement
    const { width, height } = marker.getBBox()
    return width / height
  })
  for (const shape of ['Квадрат', 'Ромб', 'Треугольник']) {
    await page.getByRole('group', { name: 'Маркер', exact: true }).getByRole('radio', { name: shape, exact: true }).check()
    await expect.poll(markerAspect).toBeCloseTo(1, 1)
  }
  await sales.click()
  const edit = inspector(page)
  await expect(edit).toBeVisible()
  await expect(edit.getByRole('textbox', { name: 'Текст подписи на холсте' })).toHaveValue('Продажи')
  await edit.getByRole('button', { name: 'Жирный', exact: true }).click()
  await expect(sales).toHaveCSS('font-weight', '700')
  await edit.getByRole('button', { name: 'Вся легенда', exact: true }).click()
  await edit.getByRole('button', { name: 'Курсив', exact: true }).click()
  await expect(sales).toHaveCSS('font-style', 'italic')
  await edit.getByRole('textbox', { name: 'Текст подписи на холсте' }).fill('Фактические продажи')
  await edit.getByRole('textbox', { name: 'Текст подписи на холсте' }).press('Enter')
  await expect(edit).toHaveCount(0)
  await expect(page.locator('.chart-canvas svg text').filter({ hasText: /^Фактические продажи$/ }).first()).toBeVisible()
  await page.locator('.chart-canvas svg text').filter({ hasText: /^Фактические продажи$/ }).first().click()
  await expect(inspector(page).getByRole('textbox', { name: 'Текст подписи на холсте' })).toHaveValue('Фактические продажи')
})

async function fixture(page: Page, kind: string, patch: Record<string, unknown> = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', route => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async ({ kind, patch }) => {
    await import('/src/index.css'); await import('/src/App.css')
    const fixture = await import('/src/test-fixtures/chartAudit.browser.tsx')
    fixture.renderInteractive(kind, { showValues: false, ...patch }, true)
  }, { kind, patch })
  await expect(page.locator('#chart-audit-host .chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
}

for (const kind of ['bar', 'horizontal-bar', 'line', 'scatter', 'boxplot', 'heatmap', 'slope'] as const) {
  test(`${kind}: axis title uses the same text and style editor`, async ({ page }) => {
    await fixture(page, kind)
    const title = 'Категории'
    await page.locator('#chart-audit-host svg text').filter({ hasText: new RegExp(`^${title}$`) }).first().click()
    const edit = inspector(page)
    await expect(edit.getByRole('textbox', { name: 'Текст подписи на холсте' })).toHaveValue(title)
    await edit.getByRole('textbox', { name: 'Текст подписи на холсте' }).fill('Новая ось')
    await edit.getByRole('spinbutton', { name: 'Размер, px', exact: true }).fill('24')
    await edit.getByRole('spinbutton', { name: 'Размер, px', exact: true }).press('Tab')
    await expect(page.locator('#chart-audit-host svg text').filter({ hasText: /^Новая ось$/ }).first()).toBeVisible()
    await edit.getByRole('button', { name: 'Закрыть редактирование подписи' }).click()
    const stored = await page.locator('#chart-audit-host').getAttribute('data-config')
    expect(JSON.parse(stored!).xAxisTitle).toBe('Новая ось')
    expect(JSON.parse(stored!).xAxisTitleText.size).toBe(24)
  })
}

for (const kind of ['bar', 'line', 'pie', 'donut', 'waffle', 'boxplot', 'scatter', 'dual-axis'] as const) {
  test(`${kind}: legend keeps the same source identity after two renames`, async ({ page }) => {
    await fixture(page, kind, { showLegend: true, showDirectLabels: false, ...(kind === 'waffle' ? { showValues: true, waffleLabelPosition: 'legend' } : {}) })
    const label = ['pie', 'donut', 'waffle'].includes(kind) ? 'Категория 1' : kind === 'scatter' || kind === 'boxplot' ? 'Группа 1' : 'Значение'
    await page.locator('#chart-audit-host svg text').filter({ hasText: label }).first().click()
    const edit = inspector(page)
    await expect(edit.getByRole('textbox', { name: 'Текст подписи на холсте' })).toBeVisible()
    await edit.getByRole('textbox', { name: 'Текст подписи на холсте' }).fill('Новое имя')
    await edit.getByRole('textbox', { name: 'Текст подписи на холсте' }).press('Enter')
    await page.locator('#chart-audit-host svg text').filter({ hasText: /^Новое имя$/ }).first().click()
    await edit.getByRole('textbox', { name: 'Текст подписи на холсте' }).fill('Второе имя')
    await expect(page.locator('#chart-audit-host svg text').filter({ hasText: /^Второе имя$/ }).first()).toBeVisible()
  })
}

test('edge numbers and dates offer typography without number or calendar settings', async ({ page }) => {
  await fixture(page, 'line', { xField: 'X', xAxisNumberSuffix: ' км', xAxisAffixScope: 'edges', numberSuffix: ' руб.', yAxisAffixScope: 'edges' })
  const label = page.locator('#chart-audit-host svg text').filter({ hasText: /руб\.$/ }).last()
  await expect(label).toHaveCSS('cursor', 'pointer')
  await label.click()
  const edit = inspector(page)
  await expect(edit.getByRole('textbox', { name: 'После числа', exact: true })).toHaveCount(0)
  await expect(edit.getByRole('combobox', { name: 'После запятой', exact: true })).toHaveCount(0)
  await expect(edit.getByRole('button', { name: 'Вся ось', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await edit.getByRole('button', { name: 'Эта подпись', exact: true }).click()
  await edit.getByRole('button', { name: 'Жирный', exact: true }).click()
  await expect(label).toHaveCSS('font-weight', '700')
  await edit.getByRole('button', { name: 'Выбрать цвет', exact: true }).click()
  await page.getByRole('button', { name: 'Цвет #36a476', exact: true }).click()
  await expect(label).toHaveCSS('fill', 'rgb(54, 164, 118)')
  const stored = JSON.parse((await page.locator('#chart-audit-host').getAttribute('data-config'))!)
  expect(stored.numberSuffix).toBe(' руб.')
  expect(stored.xAxisNumberSuffix).toBe(' км')
})

test('dates can be styled individually while date formatting stays in the sidebar', async ({ page }) => {
  await fixture(page, 'line', { dateLabelFormat: 'month-only-ru' })
  const label = page.locator('#chart-audit-host svg text').filter({ hasText: /янв/ }).first()
  await label.click()
  await expect(inspector(page).getByRole('textbox', { name: 'Текст подписи на холсте' })).toHaveCount(0)
  await expect(inspector(page).getByRole('combobox', { name: 'Формат даты' })).toHaveCount(0)
  await inspector(page).getByRole('button', { name: 'Жирный', exact: true }).click()
  await expect(label).toHaveCSS('font-weight', '700')
})

test('a right-axis label can be bold without changing the shared axis style', async ({ page }) => {
  await fixture(page, 'dual-axis', { dualAxis: { left: { type: 'bar', stacking: 'none', interpolation: 'linear', axis: { numberSuffix: ' ₽' } }, right: { type: 'line', stacking: 'none', interpolation: 'linear', axis: { numberSuffix: '%' } }, tickAlignment: 'independent', gridSide: 'left', matchColors: false, legendSideLabels: true } })
  const label = page.locator('#chart-audit-host svg text').filter({ hasText: /\d%$/ }).first()
  await label.click()
  const edit = inspector(page)
  await expect(edit).toContainText('Правая ось Y')
  await edit.getByRole('button', { name: 'Эта подпись', exact: true }).click()
  await edit.getByRole('button', { name: 'Жирный', exact: true }).click()
  await expect(label).toHaveCSS('font-weight', '700')
  const stored = JSON.parse((await page.locator('#chart-audit-host').getAttribute('data-config'))!)
  expect(stored.dualAxis.right.axis.numberSuffix).toBe('%')
  expect(stored.dualAxis.left.axis.numberSuffix).toBe(' ₽')
})

test('direct series labels use the same text editor', async ({ page }) => {
  await fixture(page, 'line', { showDirectLabels: true, showLegend: false })
  const labels = page.locator('#chart-audit-host svg text').filter({ hasText: /^(Значение|Другой)$/ })
  await labels.filter({ hasText: /^Значение$/ }).click()
  const edit = inspector(page)
  await expect(edit.getByRole('button', { name: 'Вся легенда', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.canvas-text-selection')).toHaveCount(2)
  await edit.getByRole('button', { name: 'Курсив', exact: true }).click()
  for (const label of await labels.all()) await expect(label).toHaveCSS('font-style', 'italic')
  await edit.getByRole('button', { name: 'Эта подпись', exact: true }).click()
  await expect(page.locator('.canvas-text-selection')).toHaveCount(1)
  await expect(edit.getByRole('textbox', { name: 'Текст подписи на холсте' })).toHaveValue('Значение')
  await edit.getByRole('textbox', { name: 'Текст подписи на холсте' }).fill('Прямая подпись')
  await expect(page.locator('#chart-audit-host svg text').filter({ hasText: /^Прямая подпись$/ }).first()).toBeVisible()
})

test('editor fits on a phone and closes with Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await page.locator('.chart-canvas svg text').filter({ hasText: /^Альфа$/ }).click({ force: true })
  const edit = inspector(page)
  await expect(edit).toBeVisible()
  await edit.getByRole('button', { name: 'Эта подпись', exact: true }).click()
  const bounds = (await edit.boundingBox())!
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390)
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(844)
  const selected = (await page.locator('.canvas-text-selection').boundingBox())!
  expect(bounds.x >= selected.x + selected.width || bounds.x + bounds.width <= selected.x || bounds.y >= selected.y + selected.height || bounds.y + bounds.height <= selected.y).toBe(true)
  await page.screenshot({ path: '/tmp/viiiz-canvas-text-mobile.png' })
  await edit.getByRole('textbox', { name: 'Текст подписи на холсте' }).press('Escape')
  await expect(edit).toHaveCount(0)
  await expect(page.locator('.canvas-text-selection')).toHaveCount(0)
})

test('a color scale label has only text controls and individual typography', async ({ page }) => {
  await fixture(page, 'heatmap')
  const label = page.locator('#chart-audit-host svg text').filter({ hasText: /^\d+(?:[,.]\d+)?$/ }).last()
  await label.click()
  const edit = inspector(page)
  await expect(edit).toContainText('Текст легенды')
  await expect(edit.getByRole('textbox', { name: 'Текст подписи на холсте' })).toHaveCount(0)
  await expect(edit.getByRole('combobox', { name: 'После запятой', exact: true })).toHaveCount(0)
  await edit.getByRole('button', { name: 'Жирный', exact: true }).click()
  await expect(label).toHaveCSS('font-weight', '700')
})

test('canvas text editing changes only the selected chart in a grid', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'grid.csv', mimeType: 'text/csv', buffer: Buffer.from('Категория,Значение\nАльфа,20\nБета,35\nГамма,50') })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Сетка графиков', exact: true }).click()
  await page.getByRole('button', { name: '2 колонки, 1 ряд', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить график в ячейку 1' }).click()
  await page.getByRole('button', { name: 'Линия', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить график в ячейку 2' }).click()
  await page.getByRole('button', { name: 'Линия', exact: true }).click()
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  await page.locator('.multiples-select').first().click()
  const cells = page.locator('.multiples-cell')
  await expect(cells.first().locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  await expect(cells.first().locator('svg text').filter({ hasText: /^Альфа$/ })).toBeVisible()
  const labelBox = (await cells.first().locator('svg text').filter({ hasText: /^Альфа$/ }).boundingBox())!
  await page.mouse.click(labelBox.x + labelBox.width / 2, labelBox.y + labelBox.height / 2)
  const edit = inspector(page)
  await expect(edit).toBeVisible()
  await edit.getByRole('button', { name: 'Эта подпись', exact: true }).click()
  const textField = edit.getByRole('textbox', { name: 'Текст подписи на холсте' })
  await textField.fill('Только первый')
  await edit.getByRole('button', { name: 'Жирный', exact: true }).click()
  await textField.press('Control+Enter')
  await expect(cells.first().locator('svg text').filter({ hasText: /^Только первый$/ })).toBeVisible()
  await expect(cells.first().locator('svg text').filter({ hasText: /^Только первый$/ })).toHaveCSS('font-weight', '700')
  await expect(cells.first().locator('svg text').filter({ hasText: /^Бета$/ })).toHaveCSS('font-weight', '400')
  await expect(cells.nth(1).locator('svg text').filter({ hasText: /^Альфа$/ })).toHaveCSS('font-weight', '400')
  await expect(cells.nth(1).locator('svg text').filter({ hasText: /^Альфа$/ })).toBeVisible()
  await expect(cells.nth(1).locator('svg text').filter({ hasText: /^Только первый$/ })).toHaveCount(0)
})

test('bubble size guide title uses the shared legend text editor', async ({ page }) => {
  await fixture(page, 'bubble', {
    scatterSizeLegend: true, scatterSizeLegendTitle: 'Размер пузырька',
    scatterSizeMin: 28, scatterSizeMax: 28, showXAxisLabels: false, showYAxisLabels: false,
    canvasTextOverrides: Object.fromEntries([20, 4].map((value) => [
      JSON.stringify(['legend', 'graphic', `size-scale-value:${value}`]),
      { style: { size: 32, lineHeight: 80 } },
    ])),
  })
  const values = page.locator('#chart-audit-host svg text').filter({ hasText: /^(20|4)$/ })
  await expect(values).toHaveCount(2)
  const labels = await values.evaluateAll((nodes) => nodes.map((node) => {
    const box = node.getBoundingClientRect()
    return { top: box.top, bottom: box.bottom }
  }).sort((a, b) => a.top - b.top))
  expect(labels[0].bottom).toBeLessThan(labels[1].top)
  await page.locator('#chart-audit-host svg text').filter({ hasText: /^Размер пузырька$/ }).click()
  const edit = inspector(page)
  await expect(edit.getByRole('textbox', { name: 'Текст подписи на холсте' })).toHaveValue('Размер пузырька')
  await edit.getByRole('textbox', { name: 'Текст подписи на холсте' }).fill('Объём продаж')
  await expect(page.locator('#chart-audit-host svg text').filter({ hasText: /^Объём продаж$/ })).toBeVisible()
  const title = edit.getByRole('textbox', { name: 'Текст подписи на холсте' })
  await title.press('End')
  await title.press('Enter')
  await page.keyboard.insertText('в миллионах')
  await expect(page.locator('#chart-audit-host svg text').filter({ hasText: /^в миллионах$/ })).toBeVisible()
})

test('individual ridgeline category labels have a pointer and can be edited directly', async ({ page }) => {
  await fixture(page, 'ridgeline', { showLegend: false })
  const svg = page.locator('#chart-audit-host .chart-canvas svg')
  const label = svg.locator('text').filter({ hasText: /^Другой$/ })
  await expect(label).toHaveCSS('cursor', 'pointer')
  await label.click()
  const edit = inspector(page)
  await edit.getByRole('button', { name: 'Эта подпись', exact: true }).click()
  await edit.getByRole('textbox', { name: 'Текст подписи на холсте' }).fill('Второй показатель')
  await edit.getByRole('button', { name: 'Жирный', exact: true }).click()
  await expect(svg.locator('text').filter({ hasText: /^Второй показатель$/ })).toHaveCSS('font-weight', '700')
  await expect(svg.locator('text').filter({ hasText: /^Значение$/ })).toHaveCSS('font-weight', '400')
})

test('axis text settings underline the whole axis on open and one label after switching scope', async ({ page }) => {
  await open(page)
  const alpha = page.locator('.chart-canvas svg text').filter({ hasText: /^Альфа$/ })
  await alpha.click({ force: true })
  const edit = inspector(page)
  await expect(edit.getByRole('button', { name: 'Вся ось', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const underlines = page.locator('.canvas-text-selection')
  await expect(underlines).toHaveCount(3)
  await edit.getByRole('button', { name: 'Эта подпись', exact: true }).click()
  await expect(underlines).toHaveCount(1)
  const labelBounds = (await alpha.boundingBox())!, underline = (await underlines.boundingBox())!
  expect(underline.y).toBeGreaterThan(labelBounds.y + labelBounds.height)
  await edit.getByRole('button', { name: 'Закрыть редактирование подписи' }).click()
  await expect(underlines).toHaveCount(0)
})

test('numeric ticks have typography but no editable value', async ({ page }) => {
  await fixture(page, 'scatter')
  await page.locator('#chart-audit-host svg text').filter({ hasText: /^\d+$/ }).first().click()
  await expect(inspector(page)).toBeVisible()
  await expect(inspector(page).getByRole('textbox', { name: 'Текст подписи на холсте' })).toHaveCount(0)
})

test('both dual-axis titles have one visible selection indicator', async ({ page }) => {
  await fixture(page, 'dual-axis', { dualAxis: { left: { type: 'bar', axis: { yAxisTitle: 'Левая ось' } }, right: { type: 'line', axis: { yAxisTitle: 'Правая ось' } }, axisTitlePosition: 'top' } })
  for (const text of ['Левая ось', 'Правая ось']) {
    const label = page.locator('#chart-audit-host svg text').filter({ hasText: new RegExp(`^${text}$`) }).first()
    await label.click()
    await expect(inspector(page)).toBeVisible()
    await expect(inspector(page).getByRole('textbox', { name: 'Текст подписи на холсте' })).toHaveValue(text)
    await expect(page.locator('.canvas-text-selection')).toHaveCount(1)
    const selected = (await page.locator('.canvas-text-selection').boundingBox())!, bounds = (await label.boundingBox())!
    expect(selected.x).toBeLessThanOrEqual(bounds.x)
    expect(selected.x + selected.width).toBeGreaterThanOrEqual(bounds.x + bounds.width)
    await inspector(page).getByRole('button', { name: 'Закрыть редактирование подписи' }).click()
  }
})

test('title toolbar and main text settings share size, emphasis and color indicators', async ({ page }) => {
  await open(page)
  await page.locator('.chart-canvas svg text').filter({ hasText: /^Заголовок графика$/ }).click()
  const toolbar = page.getByRole('toolbar', { name: 'Форматирование фрагмента' })
  await toolbar.getByRole('button', { name: 'Жирный', exact: true }).click()
  await expect(toolbar.getByRole('button', { name: 'Жирный', exact: true })).toHaveAttribute('aria-pressed', 'false')
  const titleStyle = page.locator('.heading-settings .text-style-editor').first()
  await titleStyle.locator('summary').click()
  await expect(titleStyle.getByRole('combobox', { name: 'Начертание', exact: true })).toHaveValue('400')
  await titleStyle.getByRole('spinbutton', { name: 'Размер, px', exact: true }).fill('31')
  await titleStyle.getByRole('spinbutton', { name: 'Размер, px', exact: true }).press('Tab')
  await expect(toolbar.getByRole('textbox', { name: 'Размер текста', exact: true })).toHaveValue('31')
  await expect(page.locator('.canvas-rich-text-content')).toHaveCSS('font-size', '31px')
  await toolbar.getByRole('button', { name: 'Подчёркивание', exact: true }).click()
  await expect(titleStyle.getByRole('button', { name: 'Подчёркивание', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(toolbar.locator('.text-color-control [data-slot=color-swatch]')).toHaveCSS('height', '3px')
  await expect(page.locator('.canvas-rich-text-content')).toBeEmpty()
  await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  await page.screenshot({ path: '/tmp/viiiz-text-toolbar-position-verified.png', fullPage: true })
})

for (const [field, text, label] of [['title', 'Заголовок графика', 'Стиль заголовка'], ['subtitle', 'Подзаголовок графика', 'Стиль подзаголовка'], ['note', 'Комментарий к графику', 'Стиль комментария'], ['source', 'Источник: данные пользователя', 'Стиль источника']] as const) {
  test(`${field}: main settings and toolbar update the same rich text`, async ({ page }) => {
    await open(page)
    await page.locator('.chart-canvas svg text').filter({ hasText: text }).first().click()
    const toolbar = page.getByRole('toolbar', { name: 'Форматирование фрагмента' })
    const controls = page.locator('.text-style-editor').filter({ has: page.locator('summary').filter({ hasText: label }) })
    await controls.locator('summary').click()
    await toolbar.getByRole('button', { name: 'Курсив', exact: true }).click()
    await expect(controls.getByRole('button', { name: 'Курсив', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await controls.getByRole('button', { name: 'Курсив', exact: true }).click()
    await expect(toolbar.getByRole('button', { name: 'Курсив', exact: true })).toHaveAttribute('aria-pressed', 'false')
    await toolbar.getByRole('button', { name: 'Подчёркивание', exact: true }).click()
    await expect(controls.getByRole('button', { name: 'Подчёркивание', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(toolbar.getByRole('button', { name: 'Подчёркивание', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await toolbar.getByRole('button', { name: 'Подчёркивание', exact: true }).click()
    await expect(controls.getByRole('button', { name: 'Подчёркивание', exact: true })).toHaveAttribute('aria-pressed', 'false')
    await expect(toolbar.getByRole('button', { name: 'Подчёркивание', exact: true })).toHaveAttribute('aria-pressed', 'false')
  })
}

test('the source field expands to show long multiline text', async ({ page }) => {
  await open(page)
  await page.getByRole('tab', { name: 'Текст', exact: true }).click()
  await page.locator('.credits-settings > summary').click()
  const source = page.getByRole('textbox', { name: 'Источник', exact: true })
  const height = (await source.boundingBox())!.height
  const value = 'Первичный источник\n' + 'Подробное описание методики и исходных данных. '.repeat(8)
  await source.fill(value)
  await expect(source).toHaveValue(value)
  await expect.poll(async () => (await source.boundingBox())!.height).toBeGreaterThan(height)
  expect(await source.evaluate((element) => element.scrollHeight <= element.clientHeight + 1)).toBe(true)
})

test('sidebar typography clears only the changed inline properties', async ({ page }) => {
  await open(page)
  const result = await page.evaluate(async () => {
    const { updateChartTextStyle, updateChartTextContent } = await import('/src/core/chartTextStyle.ts')
    const { createDefaultChartConfig } = await import('/src/entities/chart/model/defaultChartConfig.ts')
    const original = { ...createDefaultChartConfig(), titleHtml: '<b><i><span style="font-size:44px;color:red">Текст</span></i></b>' }
    const next = updateChartTextStyle(original, 'titleText', { size: 23, weight: 400 })
    const decorated = updateChartTextStyle(next, 'titleText', { underline: true, backgroundColor: '#fff1a8' })
    const renamed = updateChartTextContent(decorated, 'title', 'Другой заголовок')
    const cleared = updateChartTextStyle(renamed, 'titleText', { underline: false, backgroundColor: 'transparent' })
    return { html: next.titleHtml, renamed: renamed.titleHtml, cleared: cleared.titleHtml }
  })
  expect(result.html).not.toMatch(/<b>|font-size/)
  expect(result.html).toContain('<i>')
  expect(result.html).toContain('color: red')
  expect(result.renamed).toContain('Другой заголовок')
  expect(result.renamed).toContain('underline')
  expect(result.cleared).not.toContain('underline')
})

test('a selected title fragment shares its typography with the sidebar', async ({ page }) => {
  await open(page)
  await page.locator('.chart-canvas svg text').filter({ hasText: /^Заголовок графика$/ }).click()
  const editor = page.locator('.canvas-rich-text-content')
  await editor.fill('Заголовок продаж')
  await editor.evaluate(element => {
    const range = document.createRange(); range.setStart(element.firstChild!, 0); range.setEnd(element.firstChild!, 9)
    const selection = window.getSelection()!; selection.removeAllRanges(); selection.addRange(range)
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  })
  const toolbar = page.getByRole('toolbar', { name: 'Форматирование фрагмента' })
  const controls = page.locator('.text-style-editor').filter({ has: page.locator('summary').filter({ hasText: 'Стиль заголовка · фрагмент' }) })
  await expect(controls).toBeVisible()
  await controls.locator('summary').click()
  await toolbar.getByRole('button', { name: 'Курсив', exact: true }).click()
  await expect(controls.getByRole('button', { name: 'Курсив', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await controls.getByRole('spinbutton', { name: 'Размер, px', exact: true }).fill('28')
  await controls.getByRole('spinbutton', { name: 'Размер, px', exact: true }).press('Tab')
  await expect(toolbar.getByRole('textbox', { name: 'Размер текста', exact: true })).toHaveValue('28')
  await expect(editor.locator('span[style*="font-size"]').filter({ hasText: /^Заголовок$/ }).first()).toHaveCSS('font-size', '28px')
  const last = await editor.evaluate(element => { const node = element.lastChild!; const range = document.createRange(); range.selectNodeContents(node); return { text: range.toString(), fontSize: getComputedStyle(element).fontSize } })
  expect(last.text).toContain('продаж')
  expect(last.fontSize).not.toBe('28px')
})

test('a fragment can remove an inherited underline in either text editor', async ({ page }) => {
  await open(page)
  await page.locator('.chart-canvas svg text').filter({ hasText: /^Заголовок графика$/ }).click()
  const editor = page.locator('.canvas-rich-text-content'), toolbar = page.getByRole('toolbar', { name: 'Форматирование фрагмента' })
  await toolbar.getByRole('button', { name: 'Подчёркивание', exact: true }).click()
  await editor.fill('Заголовок продаж')
  await editor.evaluate(element => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT), text = walker.nextNode()!
    const range = document.createRange(); range.setStart(text, 0); range.setEnd(text, 9)
    const selection = window.getSelection()!; selection.removeAllRanges(); selection.addRange(range)
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  })
  const controls = page.locator('.text-style-editor').filter({ has: page.locator('summary').filter({ hasText: 'Стиль заголовка · фрагмент' }) })
  await expect(controls).toBeVisible()
  await controls.locator('summary').click()
  await expect(toolbar.getByRole('button', { name: 'Подчёркивание', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await controls.getByRole('button', { name: 'Подчёркивание', exact: true }).click()
  await expect(toolbar.getByRole('button', { name: 'Подчёркивание', exact: true })).toHaveAttribute('aria-pressed', 'false')
  const fragment = editor.locator('span').filter({ hasText: /^Заголовок$/ }).first()
  const inherited = await fragment.evaluate(element => {
    for (let node: Element | null = element; node; node = node.parentElement) if (getComputedStyle(node).textDecorationLine.includes('underline')) return true
    return false
  })
  expect(inherited).toBe(false)
  await expect(editor).toHaveText('Заголовок продаж')
})

for (const [leftType, rightType] of [['bar', 'line'], ['line', 'bar'], ['line', 'line']] as const) {
  test(`dual numeric axes select both sides with ${leftType}/${rightType}`, async ({ page }) => {
    await fixture(page, 'dual-axis', { dualAxis: { left: { type: leftType, axis: { numberSuffix: ' лев.' } }, right: { type: rightType, axis: { numberSuffix: ' прав.' } }, tickAlignment: 'independent', gridSide: 'left' } })
    for (const [suffix, title] of [['лев.', 'Ось Y'], ['прав.', 'Правая ось Y']] as const) {
      const label = page.locator('#chart-audit-host svg text').filter({ hasText: new RegExp(`\\d.*${suffix.replace('.', '\\.')}\\s*$`) }).first()
      await label.click()
      await expect(inspector(page)).toBeVisible()
      await expect(inspector(page).locator('header span')).toHaveText(title)
      await expect(inspector(page).getByRole('textbox', { name: 'Текст подписи на холсте' })).toHaveCount(0)
      await inspector(page).getByRole('button', { name: 'Жирный', exact: true }).click()
      await expect(label).toHaveCSS('font-weight', '700')
      expect(await page.locator('.canvas-text-selection').count()).toBeGreaterThan(1)
      await inspector(page).getByRole('button', { name: 'Закрыть редактирование подписи' }).click()
    }
  })
}

test('dual-axis numeric labels open settings on both sides in the editor', async ({ page }) => {
  await open(page, 'Двойные оси')
  for (const [side, title] of [['left', 'Ось Y'], ['right', 'Правая ось Y']] as const) {
    const point = await page.locator('.chart-canvas svg text').filter({ hasText: /^\d+(?:[,.]\d+)?$/ }).evaluateAll((elements, side) => {
      const boxes = elements.map(element => element.getBoundingClientRect()).filter(box => box.width && box.height).sort((a, b) => a.x - b.x)
      const box = side === 'left' ? boxes[0] : boxes.at(-1)!
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }, side)
    await page.mouse.click(point.x, point.y)
    await expect(inspector(page)).toBeVisible()
    await expect(inspector(page).locator('header span')).toHaveText(title)
    const scope = inspector(page).getByRole('group', { name: 'Область оформления' })
    await expect(scope.getByRole('button', { name: 'Вся ось', exact: true })).toHaveAttribute('aria-pressed', 'true')
    const item = scope.getByRole('button', { name: 'Эта подпись', exact: true })
    await item.click()
    await expect(item).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.canvas-text-selection')).toHaveCount(1)
    await inspector(page).getByRole('button', { name: 'Закрыть редактирование подписи' }).click()
  }
})

for (const [field, group, text] of [
  ['Заголовок', 'Заголовок и подзаголовок', 'Продажи по регионам'],
  ['Подзаголовок', 'Заголовок и подзаголовок', 'Данные по кварталам'],
  ['Комментарий', 'Комментарий и источник', 'Предварительные данные'],
  ['Источник', 'Комментарий и источник', 'Источник: отчёт'],
]) {
  test(`${field}: selecting text keeps its position`, async ({ page }) => {
    await open(page)
    await page.getByRole('tab', { name: 'Текст', exact: true }).click()
    await page.getByText(group, { exact: true }).click()
    await page.getByRole('textbox', { name: field, exact: true }).fill(text)
    const label = page.locator('.chart-canvas svg text').getByText(text, { exact: true })
    await label.hover()
    await expect(label).toHaveCSS('outline-style', 'none')
    const before = await label.evaluate(element => { const range = document.createRange(); range.selectNodeContents(element); const rect = range.getBoundingClientRect(); return { x: rect.x, y: rect.y } })
    await label.click()
    const editor = page.locator('.canvas-rich-text-content')
    await expect(editor).toHaveText(text)
    const after = await editor.evaluate(element => { const range = document.createRange(); range.selectNodeContents(element); const rect = range.getBoundingClientRect(); return { x: rect.x, y: rect.y } })
    expect(Math.abs(after.x - before.x), JSON.stringify({ before, after })).toBeLessThan(0.75)
    expect(Math.abs(after.y - before.y), JSON.stringify({ before, after })).toBeLessThan(0.75)
    await page.getByRole('toolbar', { name: 'Форматирование фрагмента' }).getByRole('button', { name: 'Курсив', exact: true }).click()
    await page.getByRole('button', { name: 'Снять выделение', exact: true }).click()
    const display = page.locator('.canvas-rich-text-display').filter({ hasText: text }).first()
    await display.hover()
    await expect(display).toHaveCSS('outline-style', 'none')
    const richBefore = await display.evaluate(element => { const range = document.createRange(); range.selectNodeContents(element); const rect = range.getBoundingClientRect(); return { x: rect.x, y: rect.y } })
    await display.click()
    const richAfter = await editor.evaluate(element => { const range = document.createRange(); range.selectNodeContents(element); const rect = range.getBoundingClientRect(); return { x: rect.x, y: rect.y } })
    expect(Math.abs(richAfter.x - richBefore.x), JSON.stringify({ richBefore, richAfter })).toBeLessThan(0.75)
    expect(Math.abs(richAfter.y - richBefore.y), JSON.stringify({ richBefore, richAfter })).toBeLessThan(0.75)
  })
}

test('text controls stay aligned when the line spacing label wraps', async ({ page }) => {
  await open(page)
  await page.getByRole('tab', { name: 'Текст', exact: true }).click()
  const headings = page.locator('.heading-settings')
  if (await headings.getAttribute('open') === null) await headings.locator(':scope > summary').click()
  const editor = headings.locator('.text-style-editor').first()
  await editor.locator('summary').click()
  const weight = editor.getByRole('combobox', { name: 'Начертание', exact: true })
  const lineSpacing = editor.getByRole('spinbutton', { name: 'Межстрочный интервал', exact: true })
  const row = editor.locator('.text-control-row').filter({ has: page.getByRole('combobox', { name: 'Начертание', exact: true }) })
  for (const width of [310, 150]) {
    await row.evaluate((element, size) => { element.style.width = `${size}px` }, width)
    const field = (await lineSpacing.boundingBox())!
    const unit = (await row.getByText('%', { exact: true }).boundingBox())!
    expect((await weight.boundingBox())!.y).toBeCloseTo(field.y, 1)
    expect(unit.x).toBeGreaterThan(field.x + field.width / 2)
    expect(unit.x + unit.width).toBeLessThan(field.x + field.width)
  }
})

test('direct legend selection underlines only series names when endpoint values are paired', async ({ page }) => {
  await fixture(page, 'line', { showDirectLabels: true, showLegend: false, showValues: true, valueLabelMode: 'ends', valueLabelEnds: 'last' })
  const svg = page.locator('#chart-audit-host .chart-canvas svg')
  await svg.locator('text').filter({ hasText: /^Значение$/ }).first().click()
  await expect(inspector(page).getByRole('button', { name: 'Вся легенда', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const lines = page.locator('.canvas-text-selection')
  await expect(lines).toHaveCount(2)
  const positions = await lines.evaluateAll((elements) => elements.map((element) => { const r = element.getBoundingClientRect(); return { x: r.x, right: r.right, y: r.y } }))
  for (const name of ['Значение', 'Другой']) {
    const rect = (await svg.locator('text').filter({ hasText: new RegExp(`^${name}$`) }).first().boundingBox())!
    expect(positions.some((line) => Math.abs(line.x - rect.x) < 3 && Math.abs(line.right - rect.x - rect.width) < 4)).toBe(true)
  }
})
