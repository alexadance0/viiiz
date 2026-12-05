import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('dual axes configure data in chart selection, group legends, restore and export', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'dual.csv', mimeType: 'text/csv', buffer: Buffer.from('Месяц,Выручка,Маржа,План\nЯнварь,100000,15,120000\nФевраль,150000,22,160000\nМарт,80000,18,100000') })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  const dualCategory = page.locator('.chart-category').filter({ has: page.getByRole('heading', { name: 'Двойные оси', exact: true }) })
  await expect(dualCategory).toHaveCount(1)
  await expect(page.locator('.chart-category').filter({ has: page.getByRole('heading', { name: 'Динамика', exact: true }) }).getByRole('button', { name: 'Двойные оси', exact: true })).toHaveCount(0)
  await dualCategory.screenshot({ path: '/tmp/viiiz-dual-axis-category.png' })
  await dualCategory.getByRole('button', { name: 'Двойные оси', exact: true }).click()
  const mapping = page.locator('.dual-axis-mapping')
  const left = mapping.getByRole('region', { name: 'Левая шкала', exact: true })
  const rightData = mapping.getByRole('region', { name: 'Правая шкала', exact: true })
  await expect(left.getByRole('checkbox', { name: 'Выручка', exact: true })).toBeChecked()
  await expect(rightData.getByRole('checkbox', { name: 'Маржа', exact: true })).toBeChecked()
  await expect(rightData.getByRole('checkbox', { name: 'Выручка', exact: true })).toBeDisabled()
  await expect(left.getByRole('checkbox', { name: 'Маржа', exact: true })).toBeDisabled()
  await left.getByRole('checkbox', { name: 'План', exact: true }).press('Space')
  await expect(left.getByRole('checkbox', { name: 'План', exact: true })).toBeChecked()
  await expect(rightData.getByRole('checkbox', { name: 'План', exact: true })).toBeDisabled()
  await left.getByRole('checkbox', { name: 'План', exact: true }).press('Space')
  await expect(rightData.getByRole('checkbox', { name: 'План', exact: true })).toBeEnabled()
  await rightData.getByRole('checkbox', { name: 'План', exact: true }).press('Space')
  await expect(left.getByRole('checkbox', { name: 'План', exact: true })).toBeDisabled()
  await rightData.getByRole('checkbox', { name: 'План', exact: true }).press('Space')
  await expect(mapping.getByRole('checkbox', { checked: true })).toHaveCount(2)
  // Removing the default left field must not move the remaining right series.
  await left.getByRole('checkbox', { name: 'Выручка', exact: true }).press('Space')
  await expect(rightData.getByRole('checkbox', { name: 'Маржа', exact: true })).toBeChecked()
  await expect(left.getByRole('checkbox', { name: 'Маржа', exact: true })).toBeDisabled()
  await left.getByRole('checkbox', { name: 'Выручка', exact: true }).press('Space')
  await left.getByRole('button', { name: 'Области', exact: true }).click()
  const canvas = page.locator('.chart-canvas-shell[data-plot-kind="dual-axis"]')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const plot = (await canvas.locator('svg').first().boundingBox())!
  await page.mouse.move(plot.x + plot.width / 2, plot.y + plot.height / 2)
  const tooltip = page.locator('.chart-tooltip:visible .chart-tooltip-table')
  await expect(tooltip.getByRole('rowgroup').filter({ hasText: 'Левая шкала' })).toContainText('Выручка')
  await expect(tooltip.getByRole('rowgroup').filter({ hasText: 'Правая шкала' })).toContainText('Маржа')
  await page.mouse.move(0, 0)
  await expect(canvas.locator('svg text').filter({ hasText: /^Левая:$/ })).toBeVisible()
  await expect(canvas.locator('svg text').filter({ hasText: /^Правая:$/ })).toBeVisible()
  const positions = await canvas.locator('svg text').evaluateAll((elements) => ['Левая:', 'Правая:'].map((label) => {
    const rect = elements.find((element) => element.textContent === label)!.getBoundingClientRect()
    return { x: rect.x, y: rect.y }
  }))
  expect(positions[1].x - positions[0].x).toBeGreaterThan(200)
  expect(Math.abs(positions[1].y - positions[0].y)).toBeLessThan(2)
  await page.getByRole('button', { name: 'Поменять шкалы местами', exact: true }).click()
  await expect(left.getByRole('checkbox', { name: 'Маржа', exact: true })).toBeChecked()
  await expect(rightData.getByRole('checkbox', { name: 'Выручка', exact: true })).toBeChecked()
  await expect(left.getByRole('checkbox', { name: 'Выручка', exact: true })).toBeDisabled()
  await page.locator('.chart-picker').evaluate((element) => { element.scrollTop = 0 })
  await page.screenshot({ path: '/tmp/viiiz-dual-axis-mapping.png', fullPage: true })
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  await expect(page.locator('.settings-panel .dual-axis-mapping')).toBeHidden()
  await expect(page.locator('.settings-panel').getByRole('button', { name: 'Поменять шкалы местами', exact: true })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Двойные оси', exact: true }).click()
  await page.locator('.legend-settings > summary').click()
  await expect(page.getByRole('tab', { name: 'Справа у рядов', exact: true })).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: 'Размещение рядов', exact: true })).toHaveValue('split')
  await page.getByRole('combobox', { name: 'Обозначение шкал', exact: true }).selectOption('series')
  await expect(canvas.locator('svg text').filter({ hasText: /Маржа · левая/ })).toBeVisible()
  await page.getByRole('combobox', { name: 'Обозначение шкал', exact: true }).selectOption('groups')
  await page.getByRole('combobox', { name: 'Размещение рядов', exact: true }).selectOption('combined')
  await expect(canvas.locator('svg text').filter({ hasText: /^Левая:$/ })).toBeVisible()
  await page.getByRole('combobox', { name: 'Размещение рядов', exact: true }).selectOption('split')
  await page.getByRole('tab', { name: 'Оси и шкалы', exact: true }).click()
  await page.getByText('Общие настройки шкал', { exact: true }).click()
  await page.getByRole('combobox', { name: 'Заголовки шкал', exact: true }).selectOption('side')
  await expect.poll(() => canvas.locator('svg text').filter({ hasText: /^Маржа$/ }).evaluateAll((elements) => elements.some((element) => { const rect = element.getBoundingClientRect(); return rect.height > rect.width * 2 }))).toBe(true)
  await page.getByRole('combobox', { name: 'Заголовки шкал', exact: true }).selectOption('top')
  await page.getByRole('tab', { name: 'Левая', exact: true }).click()
  const scale = page.locator('.dual-axis-scale')
  await scale.getByText('Диапазон шкалы', { exact: true }).click()
  await scale.getByRole('combobox', { name: 'Тип шкалы', exact: true }).selectOption('log')
  await expect(scale.getByRole('spinbutton', { name: 'Минимум', exact: true })).toBeDisabled()
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await scale.getByRole('combobox', { name: 'Тип шкалы', exact: true }).selectOption('linear')
  await page.getByText('Префиксы и суффиксы', { exact: true }).click()
  await page.getByRole('textbox', { name: 'Суффикс', exact: true }).fill('%')
  await expect(canvas.locator('svg text').filter({ hasText: /^\d+%$/ }).first()).toBeVisible()
  await expect(page.locator('.project-menu [role=status]')).toContainText(/Сохранено|Автосохранение/, { timeout: 5000 })
  await page.reload()
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(canvas.locator('svg text').filter({ hasText: /^Левая:$/ })).toBeVisible()
  await expect(canvas.locator('svg text').filter({ hasText: /^\d+%$/ }).first()).toBeVisible()
  await page.locator('.export-menu > summary').click()
  let download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG' }).click()
  const svg = await readFile((await (await download).path())!, 'utf8')
  expect(svg).toContain('Левая:')
  expect(svg).toContain('Правая:')
  expect(svg).toContain('%')
  download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать PNG' }).click()
  const png = await readFile((await (await download).path())!)
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  await page.screenshot({ path: '/tmp/viiiz-dual-axis.png', fullPage: true })
  expect(errors).toEqual([])
})

for (const mode of ['bars', 'lines', 'areas']) test(`dual axes cold render with dates, multiple series and legends: ${mode}`, async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async (mode) => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    const type = mode === 'bars' ? 'bar' : mode === 'areas' ? 'area' : 'line'
    renderConfig('dual-axis', {
      canvasWidth: 640, canvasHeight: 550, title: 'Продажи и маржа', subtitle: '', note: '', source: '',
      xField: 'Дата', yField: 'Выручка', yFields: ['Выручка', 'План', 'Маржа'], aggregation: 'none', missingMode: 'connect', showValues: false, showDirectLabels: true,
      showXAxisTitle: false, showYAxisTitle: true, seriesStyles: { Выручка: { dualAxisSide: 'left', color: '#1677a6', markerFill: '#1677a6', showMarker: true }, План: { dualAxisSide: 'left', color: '#18aeda' }, Маржа: { dualAxisSide: 'right', color: '#bd4b12', showMarker: true, markerFill: '#bd4b12' } },
      dualAxis: { left: { type, stacking: mode === 'lines' ? 'none' : 'normalized', interpolation: 'linear', axis: { yAxisTitle: 'Выручка', numberSuffix: mode === 'lines' ? ' ₽' : '' } }, right: { type: 'line', stacking: 'none', interpolation: 'linear', axis: { yAxisTitle: 'Маржа', numberSuffix: '%' } }, tickAlignment: 'independent', gridSide: 'left', matchColors: true, legendSideLabels: true },
    }, { name: 'Смешанные ряды', columns: ['Дата', 'Выручка', 'План', 'Маржа'], rows: [new Date('2024-01-01'), new Date('2024-03-01'), new Date('2024-06-01')].map((Дата, index) => ({ Дата, Выручка: 100000 + index * 10000, План: 50000 + index * 20000, Маржа: 10 + index * 3 })) })
  }, mode)
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(canvas.locator('svg text').filter({ hasText: /^Маржа$/ }).first()).toBeVisible()
  expect(await canvas.locator('svg path[stroke="#bd4b12"]').evaluateAll((elements) => elements.filter((element) => (element as SVGGraphicsElement).getBBox().width > 50).length)).toBeGreaterThan(0)
  const outside = await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).textBounds().filter((item) => item.outside))
  expect(outside).toEqual([])
  await page.screenshot({ path: `/tmp/viiiz-dual-${mode}.png` })
  expect(errors).toEqual([])
})

test('right-axis points keep selection, individual labels and decoration anchors', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const fixture = await import('/src/test-fixtures/chartAudit.browser.tsx')
    fixture.renderInteractive('dual-axis', {
      showLegend: false, showValues: false, showDirectLabels: false,
      seriesStyles: { Другой: { showMarker: true, markerFill: '#bd4b12', color: '#bd4b12' } },
      decorations: [{ id: 'link', type: 'line', x: 170, y: 120, width: 80, height: 80, color: '#123456', opacity: 1, lineWidth: 2, lineType: 'solid', endAnchor: { elementKey: 'Другой\u001fstring:Категория 1' } }],
    })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const marker = await canvas.locator('svg path[fill="#bd4b12"]').evaluateAll((elements) => {
    const mark = elements.find((element) => { const box = element.getBoundingClientRect(); return box.width > 3 && box.width < 20 && box.height > 3 })!
    const box = mark.getBoundingClientRect()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  })
  const end = await canvas.locator('svg path[stroke="#123456"]').evaluate((element) => {
    const path = element as SVGPathElement, point = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM()!)
    return { x: point.x, y: point.y }
  })
  expect(Math.hypot(end.x - marker.x, end.y - marker.y)).toBeLessThan(3)
  await page.mouse.click(marker.x, marker.y)
  await expect.poll(() => page.locator('#chart-audit-host').getAttribute('data-selection').then((value) => JSON.parse(value!).series?.name)).toBe('Другой')
  await page.mouse.click(marker.x, marker.y)
  await expect.poll(() => page.locator('#chart-audit-host').getAttribute('data-selection').then((value) => JSON.parse(value!).element?.seriesName)).toBe('Другой')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).editSelected({ label: 'Правый ряд', showLabel: true }))
  await expect(canvas.locator('svg text').filter({ hasText: /^Правый ряд$/ })).toBeVisible()
})

test('split legends wrap long names within each side on a narrow canvas', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('dual-axis', { canvasWidth: 480, canvasHeight: 600, showLegend: true, showValues: false, showDirectLabels: false, subtitle: '', note: '', source: '',
      yFields: ['Значение', 'Нижняя', 'Другой'],
      seriesStyles: { Значение: { dualAxisSide: 'left', legendLabel: 'Выручка от продажи товаров' }, Нижняя: { dualAxisSide: 'left', legendLabel: 'План продаж за период' }, Другой: { dualAxisSide: 'right', legendLabel: 'Рентабельность основной деятельности' } },
    })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const texts = await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).textBounds())
  expect(texts.filter((item) => item.outside)).toEqual([])
  const left = texts.find((item) => item.text.startsWith('Выручка'))!, right = texts.find((item) => item.text.startsWith('Рентабельность'))!
  expect(left.x + left.width).toBeLessThan(right.x)
  await page.screenshot({ path: '/tmp/viiiz-dual-legend-narrow.png' })
})

test('selected line points expose markers, segment styles and label positions; bars keep their layout', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'controls.csv', mimeType: 'text/csv', buffer: Buffer.from('Месяц,Выручка,Маржа\nЯнварь,100000,15\nФевраль,150000,22\nМарт,80000,18') })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Двойные оси', exact: true }).click()
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  const canvas = page.locator('.chart-canvas-shell[data-plot-kind="dual-axis"]')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const order = page.locator('.dual-axis-appearance')
  await order.getByRole('button', { name: 'Маржа', exact: true }).click()
  const series = page.locator('.series-editor')
  await series.getByRole('checkbox', { name: 'Показывать маркеры', exact: true }).press('Space')
  await series.getByRole('group', { name: 'Форма', exact: true }).getByRole('radio', { name: 'Ромб', exact: true }).check()
  await series.getByRole('spinbutton', { name: 'Размер, px', exact: true }).fill('16')
  await series.getByRole('spinbutton', { name: 'Размер, px', exact: true }).press('Tab')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const point = await canvas.locator('svg path[fill="#ffffff"]').evaluateAll((elements) => {
    const marker = elements.find((element) => { const box = element.getBoundingClientRect(); return box.width > 5 && box.width < 25 && box.height > 5 && box.height < 25 })!
    const rect = marker.getBoundingClientRect()
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  })
  await page.mouse.click(point.x, point.y)
  const element = page.locator('.element-editor').filter({ has: page.getByText('Выбран элемент', { exact: true }) })
  await expect(element.getByRole('checkbox', { name: 'Показывать маркер', exact: true })).toBeChecked()
  await expect(element.getByRole('group', { name: 'Форма', exact: true }).getByRole('radio', { name: 'Ромб', exact: true })).toBeChecked()
  await element.getByRole('group', { name: 'Форма', exact: true }).getByRole('radio', { name: 'Квадрат', exact: true }).check()
  await element.getByRole('spinbutton', { name: 'Толщина участка, px', exact: true }).fill('5')
  await element.getByRole('spinbutton', { name: 'Толщина участка, px', exact: true }).press('Tab')
  await element.getByRole('combobox', { name: 'Положение', exact: true }).selectOption('bottom')
  await element.getByRole('textbox', { name: 'Текст подписи', exact: true }).fill('Выделенная точка')
  await expect(canvas.locator('svg text').filter({ hasText: /^Выделенная точка$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Снять выделение', exact: true }).click()
  await page.locator('.dual-axis-appearance > .bar-settings > summary').click()
  await page.getByRole('spinbutton', { name: /Ширина (группы|столбцов), %/ }).fill('45')
  await page.getByRole('spinbutton', { name: /Ширина (группы|столбцов), %/ }).press('Tab')
  await page.getByRole('combobox', { name: 'Сортировка категорий', exact: true }).selectOption('value-desc')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await page.locator('.value-label-settings > summary').click()
  await page.getByRole('checkbox', { name: 'Показывать подписи значений', exact: true }).press('Space')
  await expect(page.getByRole('checkbox', { name: 'Автоматически помещать подпись внутрь' })).toHaveCount(0)
  await page.screenshot({ path: '/tmp/viiiz-dual-axis-controls.png', fullPage: true })
})

for (const areaSide of ['left', 'right']) test(`opaque area stays behind the ordinary line, area on ${areaSide}`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async (areaSide) => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('dual-axis', { canvasWidth: 800, canvasHeight: 560, title: 'Линия над непрозрачной областью', subtitle: '', note: '', source: '', xField: 'Период', yField: 'Линия', yFields: ['Линия', 'Область'], aggregation: 'none', areaFillOpacity: 1, showValues: false, showYAxisTitle: true,
      seriesStyles: { Линия: { color: '#1677a6', lineWidth: 6, dualAxisSide: areaSide === 'left' ? 'right' : 'left' }, Область: { color: '#bd4b12', dualAxisSide: areaSide } },
      dualAxis: { left: { type: areaSide === 'left' ? 'area' : 'line', stacking: 'none', interpolation: 'linear', axis: { yAxisTitle: 'Левая шкала' } }, right: { type: areaSide === 'right' ? 'area' : 'line', stacking: 'none', interpolation: 'linear', axis: { yAxisTitle: 'Правая шкала' } }, tickAlignment: 'independent', gridSide: 'left', matchColors: true, legendSideLabels: true },
    }, { name: 'Layers', columns: ['Период', 'Линия', 'Область'], rows: [{ Период: 'А', Линия: 15, Область: 50 }, { Период: 'Б', Линия: 22, Область: 100 }, { Период: 'В', Линия: 18, Область: 70 }] })
  }, areaSide)
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const layers = await canvas.locator('svg path').evaluateAll((elements) => ({
    area: elements.findIndex((element) => element.getAttribute('fill') === '#bd4b12' && (element as SVGGraphicsElement).getBBox().width > 100),
    line: elements.findIndex((element) => element.getAttribute('stroke') === '#1677a6' && (element as SVGGraphicsElement).getBBox().width > 100),
  }))
  expect(layers.area).toBeGreaterThanOrEqual(0)
  expect(layers.line).toBeGreaterThan(layers.area)
  const titles = await canvas.locator('svg text').evaluateAll((elements) => elements.filter((element) => element.textContent === 'Левая шкала' || element.textContent === 'Правая шкала').map((element) => {
    const rect = element.getBoundingClientRect()
    return { width: rect.width, height: rect.height, y: rect.y }
  }))
  expect(titles).toHaveLength(2)
  expect(titles.every((title) => title.width > title.height * 3)).toBe(true)
  expect(Math.abs(titles[0].y - titles[1].y)).toBeLessThan(2)
  await page.screenshot({ path: `/tmp/viiiz-dual-opaque-${areaSide}.png` })
})
