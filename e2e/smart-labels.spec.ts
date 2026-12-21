import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function mount(page: Page) {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css'); await import('/src/App.css'); await import('/src/test-fixtures/chartAudit.browser.tsx')
  })
}

test('direct series leaders fan out past staggered endpoints and avoid neighbouring labels', async ({ page }) => {
  await mount(page)
  await page.evaluate(async () => {
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    const names = ['Альфа', 'Бета', 'Гамма', 'Дельта']
    renderConfig('line', {
      canvasWidth: 900, canvasHeight: 550, xField: 'x', yField: names[0], yFields: names, yAxisMin: 0, yAxisMax: 20,
      showValues: false, showLegend: false, showDirectLabels: true, showDirectLabelLines: true,
      palette: ['#1923e3', '#36a476', '#e56b45', '#9e0142'], seriesStyles: { Бета: { legendNote: 'с уточнением' } },
    }, { name: 'Crowded ends', columns: ['x', ...names], rows: [
      { x: 1, Альфа: 14, Бета: 6, Гамма: 16, Дельта: 4 },
      { x: 2, Альфа: 10.15, Бета: 10.1, Гамма: 10.05, Дельта: 10 },
      { x: 3, Альфа: 10.15, Бета: null, Гамма: 10.05, Дельта: null },
    ] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const selector = 'path[fill="none"][stroke-linejoin="round"]'
  const shapes = await canvas.locator('svg').evaluate(async (svg, selector) => {
    const { segmentIntersectsRect } = await import('/src/features/chart-layout/geometry.ts')
    const guides = [...svg.querySelectorAll(selector)].map((guide) => {
      const path = guide.getAttribute('d')!
      const points = [...path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }))
      return { path, points, color: guide.getAttribute('stroke') }
    }).sort((a, b) => a.points[0].y - b.points[0].y)
    const colours = new Set(guides.map(({ color }) => color))
    const labels = [...svg.querySelectorAll('text')].filter((node) => colours.has(node.getAttribute('fill')))
    const hits = guides.flatMap(({ points, color }) => labels.filter((node) => node.getAttribute('fill') !== color && points.slice(1).some((end, i) => segmentIntersectsRect(node.getBBox(), points[i], end))).map((node) => node.textContent))
    const crossing = guides.slice(1).some(({ points }, index) => {
      const previous = guides[index].points
      const at = (route: typeof points, x: number) => {
        const stop = route.findIndex((point) => point.x >= x)
        if (stop <= 0) return route[Math.max(0, stop)].y
        const a = route[stop - 1], b = route[stop]
        return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x)
      }
      const min = Math.max(points[0].x, previous[0].x), max = Math.min(points.at(-1)!.x, previous.at(-1)!.x)
      return [...points, ...previous].some(({ x }) => x >= min && x <= max && at(points, x) <= at(previous, x))
    })
    return { paths: guides.map(({ path }) => path), hits, crossing }
  }, selector)
  expect(shapes.paths).toHaveLength(4)
  expect(shapes.hits).toEqual([])
  expect(shapes.crossing).toBe(false)
  const downloaded = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  const svg = await readFile((await (await downloaded).path())!, 'utf8')
  expect(shapes.paths.every((path) => svg.includes(path))).toBe(true)
})

test('automatic line labels preserve peaks and troughs without overlaps and survive SVG export', async ({ page }) => {
  await mount(page)
  await page.evaluate(async () => {
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('line', { canvasWidth: 960, canvasHeight: 600, title: 'Характерные точки', subtitle: '', note: '', source: '', xField: 'x', yField: 'value', yFields: ['value'], showValues: true, valueLabelMode: 'auto', valueLabelCount: 4, valueLabelPosition: 'auto', showDirectLabels: false, showLegend: false, yAxisMin: -12, yAxisMax: 14, numberDecimals: 2, seriesStyles: { value: { markerBorder: '#1923e3' } } }, { name: 'values', columns: ['x', 'value'], rows: [1.11, 5.22, 10.33, 7.44, -8.55, 3.66, 4.77, 6.88].map((value, index) => ({ x: 2020 + index, value })) })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const labels = canvas.locator('svg text').filter({ hasText: /^(1,11|10,33|-8,55|6,88)$/ })
  await expect(labels).toHaveCount(4)
  const marker = 'path[stroke="#1923e3"][fill="#ffffff"]:not([stroke-width="0"])'
  await expect(canvas.locator(`svg ${marker}`)).toHaveCount(4)
  const rects = await labels.evaluateAll((nodes) => nodes.map((node) => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } }))
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], b = rects[j]
    expect(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y).toBe(false)
  }
  await canvas.screenshot({ path: '/tmp/viiiz-smart-line.png' })
  const downloaded = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  const svg = await readFile((await (await downloaded).path())!, 'utf8')
  for (const value of ['1,11', '10,33', '-8,55', '6,88']) expect(svg.match(new RegExp(`>${value}<`, 'g'))).toHaveLength(1)
  const markerCount = await page.evaluate(({ svg, marker }) => new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll(marker).length, { svg, marker })
  expect(markerCount).toBe(4)
})

test('line label settings show endpoints only in endpoint mode and toggle label markers', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({
    name: 'points.csv', mimeType: 'text/csv', buffer: Buffer.from('Период,Выручка\nЯнварь,17\nФевраль,25\nМарт,12'),
  })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Линия', exact: true }).click()
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  await page.getByRole('tab', { name: 'Линия', exact: true }).click()
  const settings = page.locator('.value-label-settings')
  await settings.locator(':scope > summary').click()
  const showLabels = settings.getByRole('checkbox', { name: 'Показывать подписи значений' })
  if (!(await showLabels.isChecked())) await showLabels.press('Space')
  const mode = settings.getByRole('combobox', { name: 'Какие точки подписывать' })
  const ends = settings.getByRole('combobox', { name: 'Крайние значения', exact: true })
  const markerToggle = settings.getByRole('checkbox', { name: 'Маркеры у подписанных точек' })
  await expect(markerToggle).toBeChecked()
  await expect(ends).toHaveCount(0)
  await mode.selectOption('ends')
  await ends.selectOption('last')
  const canvas = page.locator('.chart-canvas-shell')
  const markerCount = () => canvas.locator('svg path[fill="#ffffff"][stroke]').evaluateAll((paths) => paths.filter((path) => {
    const { width, height } = path.getBoundingClientRect()
    return width >= 4 && width <= 12 && height >= 4 && height <= 12
  }).length)
  await expect.poll(markerCount).toBe(1)
  await markerToggle.press('Space')
  await expect.poll(markerCount).toBe(0)
  await expect(canvas.locator('svg text').filter({ hasText: /^12$/ })).toBeVisible()
  await markerToggle.press('Space')
  await mode.selectOption('all')
  await expect(ends).toHaveCount(0)
  await expect.poll(markerCount).toBe(3)
  await mode.selectOption('ends')
  await expect(ends).toHaveValue('last')
})

test('normalized segment labels stay inside and saved absolute totals are hidden', async ({ page }) => {
  await mount(page)
  await page.evaluate(async () => {
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('normalized-stacked-bar', { canvasWidth: 900, canvasHeight: 600, title: 'Доли и суммы', subtitle: '', note: '', source: '', xField: 'x', yFields: ['a', 'b'], showValues: true, showStackTotals: true, valueLabelPosition: 'auto', showLegend: false, showDirectLabels: false, showYAxisLabels: false, showXAxisTitle: false, showYAxisTitle: false, palette: ['#1923e3', '#36a476'] }, { name: 'values', columns: ['x', 'a', 'b'], rows: [{ x: 'A', a: 20, b: 80 }, { x: 'B', a: 40, b: 60 }] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(canvas.locator('svg text').filter({ hasText: /^100$/ })).toHaveCount(0)
  const labels = await canvas.locator('svg text').filter({ hasText: /^(20|40|60|80)%$/ }).evaluateAll((nodes) => nodes.map((node) => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } }))
  expect(labels).toHaveLength(4)
  const bars = await canvas.locator('svg path[fill="#1923e3"],svg path[fill="#36a476"]').evaluateAll((nodes) => nodes.map((node) => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } }).filter((r) => r.w > 10 && r.h > 10))
  for (const label of labels) expect(bars.some((bar) => label.x >= bar.x && label.x + label.w <= bar.x + bar.w && label.y >= bar.y && label.y + label.h <= bar.y + bar.h)).toBe(true)
})

test('focused waterfall shows grouped cumulative values without invalid SVG geometry', async ({ page }) => {
  await mount(page)
  for (const waterfallTotalStyle of ['bar', 'faded'] as const) {
    await page.evaluate(async (waterfallTotalStyle) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      renderConfig('waterfall', { canvasWidth: 1000, canvasHeight: 600, title: 'Изменения выручки', subtitle: '', note: '', source: '', xField: 'x', yField: 'value', yFields: ['value'], showValues: true, waterfallInput: 'totals', waterfallSubtotals: true, waterfallGroupField: 'group', waterfallFocusChanges: true, waterfallTotalStyle, showXAxisTitle: false, showYAxisTitle: false }, { name: 'waterfall', columns: ['x', 'value', 'group'], rows: [{ x: 'Начало', value: 1000, group: 'База' }, { x: 'Продажи', value: 1030, group: 'Операции' }, { x: 'Расходы', value: 1010, group: 'Операции' }] })
    }, waterfallTotalStyle)
    const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    await expect(canvas).toContainText('Итог: Операции')
    expect(await canvas.locator('svg').innerHTML()).not.toMatch(/NaN|Infinity/)
    await canvas.screenshot({ path: `/tmp/viiiz-waterfall-${waterfallTotalStyle}.png` })
  }
})

test('edited cells keep their original value through undo, reload and reverting', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'changes.csv', mimeType: 'text/csv', buffer: Buffer.from('Месяц;Продажи\nЯнварь;10\nФевраль;20') })
  const cell = page.locator('.review-table tbody tr').first().locator('td').nth(2)
  await cell.dblclick()
  const editor = page.getByRole('textbox', { name: 'Изменить Продажи, строка 2', exact: true })
  await editor.fill('42'); await editor.press('Enter')
  await expect(cell).toHaveClass(/changed-cell/)
  await expect(cell).toHaveAttribute('title', 'До изменения: 10')
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect(cell).not.toHaveClass(/changed-cell/)
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expect(cell).toHaveClass(/changed-cell/)
  await expect(page.locator('.project-name small')).toContainText('Сохранено в браузере')
  await page.reload()
  await expect(cell).toHaveAttribute('title', 'До изменения: 10')
  await cell.dblclick(); await editor.fill('10'); await editor.press('Enter')
  await expect(cell).not.toHaveClass(/changed-cell/)
  await page.locator('.review-table th.column-head strong').nth(1).dblclick()
  await page.getByRole('textbox', { name: 'Изменить Продажи, строка 1', exact: true }).fill('Выручка')
  await page.getByRole('textbox', { name: 'Изменить Продажи, строка 1', exact: true }).press('Enter')
  await expect(page.locator('.review-table th.column-head').nth(1)).toHaveClass(/changed-cell/)
  await page.locator('.review-layout').screenshot({ path: '/tmp/viiiz-cell-changes.png' })
})

test('the editor links annotations and reference series across panels and preserves them in export', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/editor')
  const file = await page.evaluate(async () => {
    const { createDefaultChartConfig } = await import('/src/entities/chart/model/defaultChartConfig.ts')
    const { serializeProject } = await import('/src/features/projects/project.ts')
    const base = { ...createDefaultChartConfig(), kind: 'line' as const, xField: 'x', yField: 'value', yFields: ['value'], canvasWidth: 600, canvasHeight: 450, title: '', subtitle: '', note: '', source: '', showXAxisTitle: false, showYAxisTitle: false, showValues: true }
    const first = { ...base, title: 'Первая панель', annotations: [{ id: 'shared', x: 180, y: 150, width: 220, fontSize: 18, fontFamily: base.titleText.fontFamily, backgroundColor: 'transparent', borderColor: 'transparent', textAlign: 'left' as const, fragments: [{ id: 'fragment', text: 'Общее пояснение', bold: false, italic: false, color: base.titleText.color }] }], yFields: ['value'] }
    const second = { ...base, title: 'Вторая панель', yFields: ['other'], yField: 'other' }
    return serializeProject({ format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), step: 'design', multiplesMode: true, types: { x: 'text', value: 'number', other: 'number' }, table: { name: 'Панели', columns: ['x', 'value', 'other'], rows: [{ x: 'A', value: 10, other: 30 }, { x: 'B', value: 20, other: 40 }, { x: 'C', value: 15, other: 35 }] }, config: { ...base, canvasWidth: 1300, canvasHeight: 600, multiples: { columns: 2, rows: 1, gap: 28, panels: [{ id: 'first', config: first }, { id: 'second', config: second }] } } })
  })
  await expect(page.getByLabel('Открыть файл проекта', { exact: true })).toBeEnabled()
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'panels.viiiz', mimeType: 'application/json', buffer: Buffer.from(file) })
  const charts = page.locator('.multiples-cell .chart-canvas-shell')
  await expect(charts).toHaveCount(2)
  await page.locator('.multiples-panel-name').first().click()
  await page.getByRole('tab', { name: 'Аннотации и акценты', exact: true }).click()
  await page.getByRole('button', { name: 'Общее пояснение', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Повторять во всех панелях', exact: true }).press('Space')
  await expect(charts.nth(1)).toContainText('Общее пояснение')
  await page.getByLabel('Размер, px', { exact: true }).fill('24')
  await page.getByLabel('Размер, px', { exact: true }).press('Enter')
  await page.getByRole('tab', { name: 'Линия', exact: true }).click()
  const appearance = page.locator('.line-appearance-settings')
  if (!(await appearance.evaluate((section: HTMLDetailsElement) => section.open))) await appearance.locator(':scope > summary').click()
  await appearance.getByRole('button', { name: 'value', exact: true }).click()
  const repeat = page.getByRole('checkbox', { name: 'Повторять ряд в других панелях', exact: true })
  await page.locator('.line-appearance-settings .setting-hint').hover()
  await expect(page.getByRole('tooltip')).toContainText('Добавляет этот ряд')
  await page.mouse.move(0, 0)
  await repeat.press('Space')
  await page.getByRole('combobox', { name: 'Пропуски в этом ряду', exact: true }).selectOption('connect')
  await expect(charts.nth(1)).toHaveAttribute('data-render-status', 'settled')
  await expect.poll(() => charts.nth(1).locator('svg path[stroke]').count()).toBeGreaterThan(0)
  await page.locator('.project-menu > summary').click()
  const saved = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать проект', exact: true }).click()
  const savedText = await readFile((await (await saved).path())!, 'utf8')
  const state = await page.evaluate(async (text) => {
    const project = (await import('/src/features/projects/project.ts')).parseProject(text)
    return project.config.multiples!.panels.map((panel) => ({ annotations: panel!.config.annotations, reference: panel!.config.seriesStyles.value }))
  }, savedText)
  expect(state.map((panel) => panel.annotations[0].fontSize)).toEqual([24, 24])
  for (const panel of state) expect(panel.annotations[0].width).toBeGreaterThan(150)
  expect(state[0].reference).toMatchObject({ repeatInPanels: true, missingMode: 'connect' })
  await page.locator('.export-menu > summary').click()
  const exported = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG', exact: true }).click()
  const svg = await readFile((await (await exported).path())!, 'utf8')
  expect(svg.match(/Общее пояснение/g)).toHaveLength(2)
  expect(svg).not.toMatch(/NaN|Infinity/)
  await page.locator('.canvas-paper').screenshot({ path: '/tmp/viiiz-repeated-panels.png' })
  expect(errors).toEqual([])
})

test('line labels stay vertical except for the endpoint-only mode', async ({ page }) => {
  await mount(page)
  for (const mode of ['all', 'ends'] as const) {
    await page.evaluate(async (mode) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      renderConfig('line', { canvasWidth: 900, canvasHeight: 550, title: 'Подписи линии', subtitle: '', note: '', source: '', xField: 'x', yFields: ['value'], showValues: true, valueLabelMode: mode, valueLabelPosition: 'auto', showLegend: false, showDirectLabels: false, showYAxisLabels: false, numberDecimals: 2, seriesStyles: { value: { showMarker: true, markerSize: 8 } } }, { name: 'line', columns: ['x', 'value'], rows: [{ x: 'A', value: 11.11 }, { x: 'B', value: 25.25 }, { x: 'C', value: 9.99 }] })
    }, mode)
    const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    const first = canvas.locator('svg text').filter({ hasText: /^11,11$/ }), last = canvas.locator('svg text').filter({ hasText: /^9,99$/ })
    await expect(first).toBeVisible(); await expect(last).toBeVisible()
    const markers = await canvas.locator('svg path[fill="#ffffff"]').evaluateAll((paths) => paths.map((path) => { const r = path.getBoundingClientRect(); return { x: r.x, width: r.width, height: r.height } }).filter((r) => r.width >= 4 && r.width <= 12 && r.height >= 4 && r.height <= 12).sort((a, b) => a.x - b.x))
    expect(markers).toHaveLength(3)
    const a = (await first.boundingBox())!, b = (await last.boundingBox())!
    if (mode === 'all') {
      expect(Math.abs(a.x + a.width / 2 - markers[0].x - markers[0].width / 2)).toBeLessThan(2)
      expect(Math.abs(b.x + b.width / 2 - markers[2].x - markers[2].width / 2)).toBeLessThan(2)
    } else {
      expect(a.x + a.width).toBeLessThan(markers[0].x)
      expect(b.x).toBeGreaterThan(markers[2].x + markers[2].width)
    }
    await canvas.screenshot({ path: `/tmp/viiiz-line-${mode}-labels.png` })
  }
})

test('waterfall exposes semantic colors and edits both total labels directly on canvas', async ({ page }) => {
  await page.goto('/editor')
  const file = await page.evaluate(async () => {
    const { createDefaultChartConfig } = await import('/src/entities/chart/model/defaultChartConfig.ts')
    const { serializeProject } = await import('/src/features/projects/project.ts')
    const config = { ...createDefaultChartConfig(), kind: 'waterfall' as const, xField: 'x', yField: 'value', yFields: ['value'], canvasWidth: 1000, canvasHeight: 650, title: 'Изменения', subtitle: '', note: '', source: '', showXAxisTitle: false, showYAxisTitle: false, showYAxisLabels: false, showValues: true, waterfallSignMode: 'plus-minus' as const }
    return serializeProject({ format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), step: 'design', multiplesMode: false, types: { x: 'text', value: 'number' }, table: { name: 'waterfall', columns: ['x', 'value'], rows: [{ x: 'Начало', value: 100 }, { x: 'Рост', value: 30 }, { x: 'Снижение', value: -20 }] }, config })
  })
  await expect(page.getByLabel('Открыть файл проекта', { exact: true })).toBeEnabled()
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'waterfall.viiiz', mimeType: 'application/json', buffer: Buffer.from(file) })
  const canvas = page.locator('.canvas-paper .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(canvas.locator('svg text').filter({ hasText: /^100$/ })).toBeVisible()
  await expect(canvas.locator('svg text').filter({ hasText: /^\+100$/ })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Waterfall', exact: true }).click()
  await page.locator('.waterfall-colors > summary').click()
  await expect(page.locator('.waterfall-colors .hero-color-trigger')).toHaveCount(4)
  await expect(page.locator('.palette-settings')).toHaveCount(0)
  await page.locator('.value-label-settings > summary').click()
  await expect(page.locator('.individual-value-labels')).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'Показывать суммы столбцов', exact: true })).toHaveCount(0)
  const totalName = (await canvas.locator('svg text').filter({ hasText: /^Итого$/ }).boundingBox())!
  await page.mouse.click(totalName.x + totalName.width / 2, totalName.y + totalName.height / 2)
  const text = page.getByRole('dialog', { name: 'Редактирование: подпись оси', exact: true }).getByRole('textbox', { name: 'Текст подписи на холсте', exact: true })
  await expect(text).toBeVisible()
  await text.fill('Всего')
  await expect(canvas.locator('svg text').filter({ hasText: /^Всего$/ })).toBeVisible()
  await page.keyboard.press('Escape')
  const totalValue = (await canvas.locator('svg text').filter({ hasText: /^110$/ }).boundingBox())!
  await page.mouse.click(totalValue.x + totalValue.width / 2, totalValue.y + totalValue.height / 2)
  const valueText = page.locator('.element-editor').getByRole('textbox', { name: 'Текст подписи', exact: true })
  await expect(valueText).toBeVisible()
  await valueText.fill('Итог 110')
  await expect(canvas.locator('svg text').filter({ hasText: /^Итог 110$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Снять выделение элемента', exact: true }).click()
  await page.locator('.bar-settings > summary').click()
  await page.getByRole('checkbox', { name: 'Акцент на изменениях', exact: true }).press('Space')
  const summary = page.getByRole('combobox', { name: 'Начало и итоги', exact: true })
  await expect(summary.locator('option')).toHaveCount(2)
  await expect(summary).toHaveValue('faded')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await canvas.screenshot({ path: '/tmp/viiiz-waterfall-refined.png' })
})

test('butterfly labels both accumulated sides without adding sums to individual segments', async ({ page }) => {
  await mount(page)
  await page.evaluate(async () => {
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('butterfly', { canvasWidth: 1000, canvasHeight: 600, title: 'Итоги по сторонам', subtitle: '', note: '', source: '', xField: 'x', yFields: ['a', 'b', 'c', 'd'], butterflyLeftFields: ['a', 'b'], butterflyRightFields: ['c', 'd'], showStackTotals: true, showValues: true, valueLabelPosition: 'auto', showDirectLabels: false, showLegend: false }, { name: 'butterfly', columns: ['x', 'a', 'b', 'c', 'd'], rows: [{ x: 'A', a: 20, b: 35, c: 30, d: 50 }, { x: 'B', a: 15, b: 10, c: 25, d: 5 }] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(canvas.locator('svg text').filter({ hasText: /^55$/ })).toHaveCount(1)
  await expect(canvas.locator('svg text').filter({ hasText: /^80$/ })).toHaveCount(1)
  expect(await canvas.locator('svg').innerHTML()).not.toMatch(/NaN|Infinity/)
  await canvas.screenshot({ path: '/tmp/viiiz-butterfly-totals.png' })
})

test('value label series settings are hidden for a single series', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'points.csv', mimeType: 'text/csv', buffer: Buffer.from('Период,Выручка\nЯнварь,17\nФевраль,25\nМарт,12') })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Линия', exact: true }).click()
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  await page.getByRole('tab', { name: 'Линия', exact: true }).click()
  const settings = page.locator('.value-label-settings')
  await settings.locator(':scope > summary').click()
  const enabled = settings.getByRole('checkbox', { name: 'Показывать подписи значений' })
  if (!(await enabled.isChecked())) await enabled.press('Space')
  await expect(settings.locator('.series-label-list')).toHaveCount(0)
})

test('histogram exposes label settings for each distribution group', async ({ page }) => {
  await page.goto('/editor')
  const file = await page.evaluate(async () => {
    const { createDefaultChartConfig } = await import('/src/entities/chart/model/defaultChartConfig.ts')
    const { serializeProject } = await import('/src/features/projects/project.ts')
    const table = { name: 'groups', columns: ['group', 'value'], rows: [{ group: 'A', value: 1 }, { group: 'A', value: 2 }, { group: 'B', value: 3 }, { group: 'B', value: 4 }] }
    const config = { ...createDefaultChartConfig(), kind: 'histogram' as const, xField: 'group', yField: 'value', yFields: ['value'], distributionGroupField: 'group', distributionHistogramLabels: 'count' as const }
    return serializeProject({ format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), table, types: { group: 'text', value: 'number' }, config, step: 'design', multiplesMode: false })
  })
  await expect(page.getByLabel('Открыть файл проекта', { exact: true })).toBeEnabled()
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'histogram.viiiz', mimeType: 'application/json', buffer: Buffer.from(file) })
  const settings = page.locator('.value-label-settings')
  await settings.locator(':scope > summary').click()
  const rows = settings.locator('.series-label-list .legend-series-row')
  await expect(rows).toHaveCount(2)
  const row = rows.filter({ has: page.getByLabel('Настройки подписи · A', { exact: true }) })
  await row.locator('.legend-series-details > summary').click()
  await row.getByRole('combobox', { name: 'Что показывать' }).selectOption('range')
  await row.getByRole('spinbutton', { name: 'Знаков в границах' }).fill('2')
  await expect(row.getByRole('spinbutton', { name: 'Знаков в границах' })).toHaveValue('2')
})

test('direct series labels clear the adjacent endpoint values on both sides', async ({ page }) => {
  await mount(page)
  for (const side of ['left', 'right'] as const) {
    await page.evaluate(async (side) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      renderConfig('line', { canvasWidth: 1000, canvasHeight: 600, title: '', subtitle: '', note: '', source: '', xField: 'x', yField: 'first', yFields: ['first', 'second'], showValues: true, valueLabelMode: 'ends', valueLabelEnds: 'both', showDirectLabels: true, yAxisPosition: side === 'right' ? 'left' : 'right', numberDecimals: 0, numberSuffix: ' единиц', seriesStyles: { first: { legendLabel: 'Альфа', color: '#123456' }, second: { legendLabel: 'Бета', color: '#a32a44' } } }, { name: 'points', columns: ['x', 'first', 'second'], rows: [{ x: 'a', first: 12345, second: 9999 }, { x: 'b', first: 15345, second: 6999 }, { x: 'c', first: 18456, second: 4999 }] })
    }, side)
    const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    const names = ['Альфа', 'Бета']
    const values = side === 'right' ? ['18 456 единиц', '4 999 единиц'] : ['12 345 единиц', '9 999 единиц']
    for (let i = 0; i < names.length; i++) {
      const name = canvas.locator('svg text').filter({ hasText: new RegExp(`^${names[i]}$`) }).first()
      const value = canvas.locator('svg text').filter({ hasText: new RegExp(`^${values[i].replaceAll(' ', '\\s')}$`) }).first()
      await expect(name).toBeVisible()
      await expect(value).toBeVisible()
      const a = (await name.boundingBox())!, b = (await value.boundingBox())!, bounds = (await canvas.boundingBox())!
      expect(a.x).toBeGreaterThanOrEqual(bounds.x)
      expect(a.x + a.width).toBeLessThanOrEqual(bounds.x + bounds.width)
      if (side === 'right') expect(a.x).toBeGreaterThanOrEqual(b.x + b.width + 2)
      else expect(a.x + a.width).toBeLessThanOrEqual(b.x - 2)
    }
  }
})

test('nearby endpoint values move with their series names and leaders', async ({ page }) => {
  await mount(page)
  await page.evaluate(async () => {
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('line', { canvasWidth: 1100, canvasHeight: 650, title: 'Выручка компаний', subtitle: 'Квартальные данные, млн ₽', note: '', source: '', xField: 'period', yField: 'Альфа', yFields: ['Альфа', 'Бета', 'Гамма', 'Дельта'], yAxisMin: 0, yAxisMax: 140, showValues: true, valueLabelMode: 'ends', valueLabelEnds: 'last', showDirectLabels: true, showLegend: false, numberDecimals: 1, seriesStyles: { Альфа: { color: '#1b5b95' }, Бета: { color: '#e2793c' }, Гамма: { color: '#299173' }, Дельта: { color: '#a34d72' } } }, { name: 'Проверка', columns: ['period', 'Альфа', 'Бета', 'Гамма', 'Дельта'], rows: [{ period: 'I кв.', Альфа: 58, Бета: 92, Гамма: 36, Дельта: 112 }, { period: 'II кв.', Альфа: 72, Бета: 86, Гамма: 53, Дельта: 100 }, { period: 'III кв.', Альфа: 88, Бета: 83, Гамма: 70, Дельта: 93 }, { period: 'IV кв.', Альфа: 92.4, Бета: 91.8, Гамма: 91.2, Дельта: 90.6 }] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const pairs = [['92,4', 'Альфа'], ['91,8', 'Бета'], ['91,2', 'Гамма'], ['90,6', 'Дельта']]
  const positions = []
  for (const [value, name] of pairs) {
    const number = canvas.locator('svg text').filter({ hasText: new RegExp(`^${value}$`) })
    const label = canvas.locator('svg text').filter({ hasText: new RegExp(`^${name}$`) })
    await expect(number).toBeVisible(); await expect(label).toBeVisible()
    const a = (await number.boundingBox())!, b = (await label.boundingBox())!
    expect(Math.abs((a.y + a.height / 2) - (b.y + b.height / 2))).toBeLessThan(3)
    expect(a.x + a.width).toBeLessThanOrEqual(b.x)
    positions.push({ top: Math.min(a.y, b.y), bottom: Math.max(a.y + a.height, b.y + b.height) })
  }
  positions.sort((a, b) => a.top - b.top)
  for (let i = 1; i < positions.length; i++) expect(positions[i].top).toBeGreaterThanOrEqual(positions[i - 1].bottom)
  await canvas.screenshot({ path: '/private/tmp/viiiz-close-endpoints-fixed.png' })
  const downloaded = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  const svg = await readFile((await (await downloaded).path())!, 'utf8')
  await page.setContent(svg)
  for (const [value, name] of pairs) {
    const number = page.locator('svg text').filter({ hasText: new RegExp(`^${value}$`) })
    const label = page.locator('svg text').filter({ hasText: new RegExp(`^${name}$`) })
    await expect(number).toBeVisible(); await expect(label).toBeVisible()
    const a = (await number.boundingBox())!, b = (await label.boundingBox())!
    expect(Math.abs((a.y + a.height / 2) - (b.y + b.height / 2))).toBeLessThan(3)
  }
})

for (const axisSide of ['left', 'right'] as const) test(`crowded stacked labels connect to their segments with axis ${axisSide}`, async ({ page }) => {
  await mount(page)
  await page.evaluate(async (axisSide) => {
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    const names = ['Банки', 'Небанковские финансовые организации', 'Нефинансовые корпорации', 'Государственный сектор', 'Домохозяйства и НКООДХ', 'Прочие и нераспределенные']
    const colors = ['#49229c', '#8e00a6', '#c71191', '#e93c81', '#fa7762', '#f9a353']
    const values = [8, 3.9, .18, .16, .14, .82]
    const rows = Array.from({ length: 10 }, (_, index) => ({ x: String(2017 + index), ...Object.fromEntries(names.map((name, i) => [name, values[i] * (.8 + index / 50)])) }))
    renderConfig('stacked-bar', { canvasWidth: 1050, canvasHeight: 700, title: '', subtitle: '', note: '', source: '', xField: 'x', yField: names[0], yFields: names, yAxisMin: 0, yAxisMax: 15, showValues: false, showLegend: false, showDirectLabels: true, showDirectLabelLines: true, directLabelMaxWidth: 210, yAxisPosition: axisSide, palette: colors }, { name: 'Sectors', columns: ['x', ...names], rows })
  }, axisSide)
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const geometry = await canvas.locator('svg').evaluate((svg, axisSide) => {
    const colors = ['#49229c', '#8e00a6', '#c71191', '#e93c81', '#fa7762', '#f9a353']
    const svgLeft = svg.getBoundingClientRect().left
    return colors.map((color) => {
      const labels = [...svg.querySelectorAll('text')].filter((node) => node.getAttribute('fill')?.toLowerCase() === color).map((node) => { const r = node.getBoundingClientRect(); return { text: node.textContent, x: r.x, y: r.y, right: r.right, bottom: r.bottom } })
      const lines = [...svg.querySelectorAll('path[fill="none"]')].filter((node) => node.getAttribute('stroke')?.toLowerCase() === color && node.getAttribute('stroke-linejoin') === 'round').map((node) => node.getAttribute('d'))
      const bars = [...svg.querySelectorAll('path')].filter((node) => node.getAttribute('fill')?.toLowerCase() === color).map((node) => {
        const box = node.getBBox(), matrix = node.getCTM()!
        const a = new DOMPoint(box.x, box.y).matrixTransform(matrix), b = new DOMPoint(box.x + box.width, box.y + box.height).matrixTransform(matrix)
        return { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), middle: (a.y + b.y) / 2 }
      }).sort((a, b) => axisSide === 'left' ? b.right - a.right : a.left - b.left)
      return { color, labels, lines, bars, svgLeft }
    })
  }, axisSide)

  expect(geometry.every(({ labels }) => labels.length > 0)).toBe(true)
  for (let i = 0; i < geometry.length; i++) for (let j = i + 1; j < geometry.length; j++) for (const a of geometry[i].labels) for (const b of geometry[j].labels) expect(a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y).toBe(false)
  for (const { lines, bars, labels, svgLeft } of geometry) {
    expect(lines).toHaveLength(1)
    expect(bars.length).toBeGreaterThan(0)
    for (const label of labels) expect(axisSide === 'left' ? label.x - svgLeft > bars[0].right : label.right - svgLeft < bars[0].left).toBe(true)
    const points = [...lines[0]!.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }))
    expect(points[0].x).toBeCloseTo(axisSide === 'left' ? bars[0].right : bars[0].left, 0)
    expect(points[0].y).toBeCloseTo(bars[0].middle, 0)
    expect(Math.abs(points.at(-1)!.x - points[0].x)).toBeGreaterThan(30)
  }
  const downloaded = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  const exported = await readFile((await (await downloaded).path())!, 'utf8')
  for (const { lines } of geometry) expect(exported).toContain(lines[0])
})
