import { test, expect, type Page } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'

async function loadMarkets(page: Page) {
  await page.locator('.upload-card input').setInputFiles({ name: 'markets.csv', mimeType: 'text/csv', buffer: Buffer.from('Рынок,Альфа,Бета,Гамма,Другие\nСмартфоны,180,120,60,40\nНоутбуки,60,80,30,30\nПланшеты,40,20,25,15\nЧасы,15,10,15,10') })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Marimekko', exact: true }).click()
  const group = page.getByRole('group', { name: 'Сегменты / числовые показатели', exact: true })
  while (await group.getByRole('checkbox', { checked: false }).count()) await group.getByRole('checkbox', { checked: false }).first().press('Space')
}

const output = 'output/chart-layout-system-2026-10-04'
async function mount(page: Page) {
  await page.setViewportSize({ width: 1250, height: 950 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    await import('/src/test-fixtures/chartAudit.browser.tsx')
  })
  await mkdir(output, { recursive: true })
}
const settled = (page: Page) => expect(page.locator('#chart-audit-host .chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
const texts = (page: Page) => page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).textBounds())

test('butterfly reserves readable categories on both sides and uses one axis title', async ({ page }) => {
  await mount(page)
  for (const placement of ['left', 'right', 'center']) {
    await page.evaluate(async (placement) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      const { marimekkoDemoTable } = await import('/src/core/demoData.ts')
      renderConfig('butterfly', { xField: 'Рынок', yFields: ['Альфа', 'Бета'], yField: 'Альфа', butterflyLeftFields: ['Альфа'], butterflyRightFields: ['Бета'], butterflyCategoryPosition: placement, xAxisLabelRotate: 0, xAxisLabelOverflow: 'wrap', yAxisTitle: 'Объём рынка', showYAxisTitle: true, showXAxisTitle: false, showLegend: true, legendPosition: 'right' }, marimekkoDemoTable)
    }, placement)
    await settled(page)
    const visible = await texts(page)
    for (const label of ['Смартфоны', 'Ноутбуки', 'Планшеты', 'Часы']) expect(visible.filter((item) => item.text === label), `${placement}: ${label}`).toHaveLength(1)
    expect(visible.filter((item) => item.text === 'Объём рынка')).toHaveLength(1)
    const category = visible.find((item) => item.text === 'Смартфоны')!
    const value = visible.find((item) => item.text === (placement === 'right' ? '120' : '180'))!
    if (placement === 'left') expect(category.x + category.width + 8).toBeLessThan(value.x)
    if (placement === 'right') expect(value.x + value.width + 8).toBeLessThan(category.x)
    expect(visible.some((item) => /[…]|\.\.\./.test(item.text))).toBe(false)
    expect(visible.filter((item) => item.outside)).toEqual([])
    await page.locator('#chart-audit-host .chart-canvas-shell').screenshot({ path: `${output}/butterfly-${placement}.png` })
  }
})

test('side legends reserve complete names including multiline and long labels', async ({ page }) => {
  await mount(page)
  for (const kind of ['horizontal-normalized-stacked-bar', 'line', 'pie']) for (const side of ['left', 'right']) {
    await page.evaluate(async ({ kind, side }) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      const { marimekkoDemoTable } = await import('/src/core/demoData.ts')
      renderConfig(kind, { xField: 'Рынок', yField: 'Альфа', yFields: kind === 'pie' ? ['Альфа'] : ['Альфа', 'Бета', 'Гамма', 'Другие'], showXAxisTitle: false, showYAxisTitle: false, showValues: false, showLegend: true, legendPosition: side, seriesStyles: { Другие: { legendLabel: 'Остальные производители' }, Бета: { legendLabel: 'Бета\nРоссийский рынок' } }, xAxisLabelRotate: 'auto', xAxisLabelOverflow: 'auto' }, marimekkoDemoTable)
    }, { kind, side })
    await settled(page)
    const visible = await texts(page)
    if (kind !== 'pie') expect(visible.filter((item) => item.text === 'Остальные производители')).toHaveLength(1)
    expect(visible.some((item) => /[…]|\.\.\./.test(item.text))).toBe(false)
    expect(visible.filter((item) => item.outside)).toEqual([])
    await page.locator('#chart-audit-host .chart-canvas-shell').screenshot({ path: `${output}/${kind}-${side}.png` })
  }
})

test('wrapped legends reserve the configured gap above and below the plot', async ({ page }) => {
  await mount(page)
  const chart = page.locator('#chart-audit-host .chart-canvas-shell')
  for (const kind of ['marimekko', 'kde-plot', 'line'] as const) for (const position of ['top', 'bottom'] as const) {
    await page.evaluate(async ({ kind, position }) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      const fields = ['A', 'B', 'C', 'D', 'E', 'F']
      const columns = ['year', ...fields]
      const rows = Array.from({ length: 6 }, (_, i) => Object.fromEntries([['year', 2020 + i], ...fields.map((name, j) => [name, (i + 1) * (j + 1)])]))
      renderConfig(kind, {
        canvasWidth: 650, canvasHeight: 680, xField: 'year', yField: 'A', yFields: fields,
        distributionGroupField: undefined, distributionLayoutMode: 'measures', showLegend: true, legendPosition: position, legendPlotGap: 24,
        showHorizontalGrid: true, showVerticalGrid: false, showZeroLine: false, gridColor: '#1677a6', showDirectLabels: false, showValues: false,
        seriesStyles: Object.fromEntries(fields.map((name) => [name, { legendLabel: `Ряд ${name} — длинное название` }])),
      }, { name: 'Legend', columns, rows })
    }, { kind, position })
    await settled(page)
    const layout = await chart.evaluate((element, position) => {
      const labels = [...element.querySelectorAll('svg text')].filter((text) => /^Ряд [A-F]/.test(text.textContent ?? '')).map((text) => text.getBoundingClientRect())
      const grid = [...element.querySelectorAll('svg [stroke="#1677a6"]')].map((path) => path.getBoundingClientRect()).filter((rect) => rect.width > 10)
      const gap = position === 'top'
        ? Math.min(...grid.map((rect) => rect.top)) - Math.max(...labels.map((rect) => rect.bottom))
        : Math.min(...labels.map((rect) => rect.top)) - Math.max(...grid.map((rect) => rect.bottom))
      return { labels: labels.length, grid: grid.length, rows: new Set(labels.map((rect) => Math.round(rect.top))).size, gap }
    }, position)
    const context = `${kind}, ${position}`
    expect(layout.labels, context).toBe(6)
    expect(layout.grid, context).toBeGreaterThan(0)
    expect(layout.rows, context).toBeGreaterThanOrEqual(3)
    expect(layout.gap, context).toBeGreaterThanOrEqual(23)
  }
})

test('all point-category dynamics keep Y labels on the document margin', async ({ page }) => {
  test.setTimeout(90_000)
  await mount(page)
  for (const kind of ['line', 'spline', 'step-line', 'indexed-line', 'area', 'stacked-area', 'normalized-stacked-area', 'range-line', 'step-range-line', 'confidence-line', 'moving-average-line', 'moving-average-scatter']) {
    await page.evaluate(async (kind) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      const { marimekkoDemoTable } = await import('/src/core/demoData.ts')
      renderConfig(kind, { xField: 'Рынок', yField: 'Альфа', yFields: ['Альфа', 'Бета'], rangeLowerField: 'Бета', rangeUpperField: 'Альфа', intervalGroups: [{ main: 'Альфа', lower: 'Бета', upper: 'Гамма' }], indexBaseXValue: 'string:Смартфоны', movingAverageWindow: 2, showXAxisTitle: false, showYAxisTitle: false, showValues: false, showLegend: false, showDirectLabels: false, xAxisLabelRotate: 0, xAxisLabelOverflow: 'auto' }, marimekkoDemoTable)
    }, kind)
    await settled(page)
    const visible = await texts(page)
    const ticks = visible.filter((item) => /^\d+[.,]?\d*%?$/.test(item.text))
    expect(ticks.length, kind).toBeGreaterThan(1)
    for (const tick of ticks) expect(Math.abs(tick.x - 32), `${kind}: ${tick.text}`).toBeLessThan(1)
    expect(visible.filter((item) => item.outside), kind).toEqual([])
  }
  await page.locator('#chart-audit-host .chart-canvas-shell').screenshot({ path: `${output}/categorical-dynamics.png` })
})

test('the highlighted zero line reaches the grid edges under scale labels', async ({ page }) => {
  await mount(page)
  const chart = page.locator('#chart-audit-host .chart-canvas-shell')
  for (const kind of ['step-line', 'dual-axis', 'scatter'] as const) {
    await page.evaluate(async (kind) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      const columns = ['year', 'value', 'second']
      const rows = [{ year: 2024, value: 3, second: 8 }, { year: 2025, value: 8, second: 19 }]
      renderConfig(kind, {
        xField: 'year', yField: 'value', yFields: kind === 'scatter' ? ['value'] : ['value', 'second'],
        yAxisMin: 0, yAxisMax: 10, yAxisStep: 2, showYAxisLabels: true, valueAxisLabelPlacement: 'above-grid', showZeroLine: true,
        showHorizontalGrid: true, gridColor: '#667788', zeroLineColor: '#aa3377', zeroLineType: 'dashed', zeroLineWidth: 3,
        dualAxis: kind === 'dual-axis' ? {
          left: { type: 'bar', stacking: 'none', interpolation: 'linear' },
          right: { type: 'line', stacking: 'none', interpolation: 'linear' },
          tickAlignment: 'aligned', gridSide: 'left', matchColors: false, legendSideLabels: false,
        } : undefined,
      }, { name: 'Grid', columns, rows })
    }, kind)
    await settled(page)
    await expect.poll(() => chart.evaluate((element) => {
      const zeros = element.querySelectorAll('svg path[stroke="#aa3377"]')
      const zero = zeros[0]
      const line = zero?.getBoundingClientRect()
      const grid = [...element.querySelectorAll('svg path[stroke="#667788"]')]
        .map((path) => path.getBoundingClientRect()).filter((rect) => rect.width > 10 && rect.height < 1)
      return Boolean(zeros.length === 1 && line && zero.hasAttribute('stroke-dasharray') && grid.length && line.width > 100
        && Math.abs(line.left - Math.min(...grid.map((rect) => rect.left))) < 1
        && Math.abs(line.right - Math.max(...grid.map((rect) => rect.right))) < 1)
    }), { message: kind }).toBe(true)
  }
})

test('rotated edge categories fit both X sides without moving Y labels', async ({ page }) => {
  await mount(page)
  for (const rotation of [0, 45, 90]) for (const side of ['top', 'bottom']) {
    await page.evaluate(async ({ rotation, side }) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      const { marimekkoDemoTable } = await import('/src/core/demoData.ts')
      renderConfig('line', { xField: 'Рынок', yField: 'Альфа', yFields: ['Альфа'], xAxisLabelRotate: rotation, xAxisPosition: side, xAxisLabelOverflow: 'auto', showXAxisTitle: false, showYAxisTitle: false, showLegend: false, showValues: false }, marimekkoDemoTable)
    }, { rotation, side })
    await settled(page)
    const visible = await texts(page)
    expect(visible.filter((item) => item.outside)).toEqual([])
    expect(visible.filter((item) => item.text === 'Смартфоны')).toHaveLength(1)
    for (const tick of visible.filter((item) => /^\d+$/.test(item.text))) expect(Math.abs(tick.x - 32)).toBeLessThan(1)
  }
})

test('automatic rotation uses the final plot width and never breaks country names', async ({ page }) => {
  await mount(page)
  await page.evaluate(async () => {
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    const names = ['США', 'Китай', 'Германия', 'Япония', 'Индия', 'Великобритания', 'Франция', 'Италия', 'Канада', 'Бразилия']
    renderConfig('bar', { canvasWidth: 800, xField: 'Страна', yField: 'ВВП', yFields: ['ВВП'], aggregation: 'none', showXAxisTitle: false, showYAxisTitle: false, showLegend: false, xAxisLabelRotate: 'auto', xAxisLabelOverflow: 'auto' }, { name: 'GDP', columns: ['Страна', 'ВВП'], rows: names.map((Страна, index) => ({ Страна, ВВП: 29 - index * 2 })) })
  })
  await settled(page)
  const visible = await texts(page)
  expect(visible.filter((item) => item.text === 'Великобритания')).toHaveLength(1)
  expect(visible.filter((item) => item.outside)).toEqual([])
  const category = page.locator('#chart-audit-host svg text').filter({ hasText: /^Великобритания$/ })
  const bounds = await category.boundingBox()
  expect(bounds!.height).toBeGreaterThan(bounds!.width * 2)
  await page.locator('#chart-audit-host .chart-canvas-shell').screenshot({ path: `${output}/gdp-auto-rotation.png` })
  const download = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  await (await download).saveAs(`${output}/gdp-auto-rotation.svg`)
})


test('real editor chart switches reset legends, values and wrapping', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  await loadMarkets(page)
  await page.getByRole('button', { name: /^Столбцы$/ }).click()
  await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  // Marimekko enables values and its legend by default. Neither leaks into Bar.
  const bars = page.locator('.canvas-paper svg text')
  await expect(bars.filter({ hasText: /^Альфа$/ })).toHaveCount(0)
  await expect(bars.filter({ hasText: /^180$/ })).toHaveCount(0)
  await expect(bars.filter({ hasText: /^Смартфоны$/ })).toHaveCount(1)
  await page.getByRole('button', { name: /^Marimekko$/ }).click()
  await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  await expect(page.locator('.canvas-paper svg text').filter({ hasText: /^Альфа$/ })).toHaveCount(1)
  await page.getByRole('button', { name: /^Линия$/ }).click()
  await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  await expect(page.locator('.canvas-paper svg text').filter({ hasText: /^Альфа$/ })).toHaveCount(0)
})


test('edge category labels remain editable in the real editor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  await loadMarkets(page)
  await page.getByRole('button', { name: /^Линия$/ }).click()
  await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  const label = page.locator('.canvas-paper svg text').filter({ hasText: /^Смартфоны$/ })
  const revision = Number(await page.locator('.chart-canvas-shell').getAttribute('data-render-revision'))
  await label.click({ force: true })
  await expect.poll(async () => Number(await page.locator('.chart-canvas-shell').getAttribute('data-render-revision'))).toBeGreaterThan(revision)
  await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  await label.click({ force: true })
  await expect(page.locator('.canvas-rich-text-content')).toBeVisible()
  await expect(page.locator('.canvas-rich-text-content')).toHaveText('Смартфоны')
})

test('direct series labels preserve whole words in preview and export', async ({ page }) => {
  await mount(page)
  await page.evaluate(async () => {
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    const { marimekkoDemoTable } = await import('/src/core/demoData.ts')
    renderConfig('normalized-stacked-area', {
      xField: 'Рынок', yField: 'Альфа', yFields: ['Альфа', 'Бета', 'Гамма', 'Другие'],
      showXAxisTitle: false, showYAxisTitle: false, showValues: false,
      showLegend: false, showDirectLabels: true,
      seriesStyles: { Другие: { legendLabel: 'Текущий год' } },
    }, marimekkoDemoTable)
  })
  await settled(page)
  const visible = await texts(page)
  for (const name of ['Альфа', 'Бета', 'Гамма', 'Текущий год']) expect(visible.filter((item) => item.text === name)).toHaveLength(1)
  expect(visible.filter((item) => item.outside)).toEqual([])
  await page.locator('#chart-audit-host .chart-canvas-shell').screenshot({ path: `${output}/direct-labels.png` })
  const download = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  const svgPath = `${output}/direct-labels.svg`
  await (await download).saveAs(svgPath)
  const svg = await readFile(svgPath, 'utf8')
  expect(svg).toContain('Текущий год')
})

test('every horizontal category family rotates complete country names when slots are too narrow', async ({ page }) => {
  test.setTimeout(120_000)
  await mount(page)
  const kinds = ['bar', 'stacked-bar', 'normalized-stacked-bar', 'marimekko', 'waterfall', 'lollipop', 'dumbbell', 'line', 'spline', 'step-line', 'indexed-line', 'bump', 'area', 'stacked-area', 'normalized-stacked-area', 'range-line', 'step-range-line', 'confidence-line', 'moving-average-line', 'moving-average-scatter', 'heatmap', 'boxplot', 'violinplot', 'strip-plot', 'jitter-plot', 'beeswarm', 'raincloud', 'ridgeline', 'barcode-plot', 'counts-plot']
  for (const kind of kinds) for (const side of ['top', 'bottom']) {
    await page.evaluate(async ({ kind, side }) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      const names = ['США', 'Китай', 'Германия', 'Япония', 'Индия', 'Великобритания', 'Франция', 'Италия', 'Канада', 'Бразилия']
      renderConfig(kind, {
        canvasWidth: 800, xField: 'Страна', yField: 'ВВП', yFields: ['ВВП', 'place'],
        aggregation: 'none', showXAxisTitle: false, showYAxisTitle: false,
        showLegend: false, showDirectLabels: false, showValues: false,
        xAxisPosition: side, xAxisLabelRotate: 0, xAxisLabelOverflow: 'wrap',
        distributionGroupField: 'Страна', distributionLayoutMode: 'categories', distributionOrientation: 'vertical',
        heatmapYField: 'Группа', dumbbellOrientation: 'vertical', dumbbellStartField: 'ВВП', dumbbellEndField: 'place',
        rangeLowerField: 'place', rangeUpperField: 'ВВП', intervalGroups: kind === 'confidence-line' ? [{ main: 'ВВП', lower: 'place', upper: 'upper' }] : [],
        movingAverageWindow: 2, indexBaseXValue: 'string:США',
      }, { name: 'Countries', columns: ['Страна', 'ВВП', 'place', 'upper', 'Группа'], rows: names.map((Страна, index) => ({ Страна, ВВП: 29 - index * 2, place: index + 1, upper: 39 - index * 2, Группа: 'Группа' })) })
    }, { kind, side })
    await settled(page)
    const visible = await texts(page)
    const country = visible.filter((item) => item.text === 'Великобритания')
    expect(country, `${kind} ${side}`).toHaveLength(1)
    expect(country[0].height, `${kind} ${side}: rotation`).toBeGreaterThan(country[0].width * 2)
    expect(visible.filter((item) => item.outside), `${kind} ${side}: bounds`).toEqual([])
    if (['waterfall', 'marimekko'].includes(kind) && side === 'bottom') await page.locator('#chart-audit-host .chart-canvas-shell').screenshot({ path: `${output}/${kind}-countries-fit.png` })
  }
})

test('outer category alignment follows the document edge with and without ticks', async ({ page }) => {
  await mount(page)
  for (const side of ['left', 'right']) for (const ticks of [false, true]) for (const gap of [4, 16]) {
    await page.evaluate(async ({ side, ticks, gap }) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      const { marimekkoDemoTable } = await import('/src/core/demoData.ts')
      renderConfig('horizontal-bar', { xField: 'Рынок', yField: 'Альфа', yFields: ['Альфа'], showLegend: false, showValues: false, showXAxisTitle: false, showYAxisTitle: false, yAxisPosition: side, categoryAxisLabelAlignment: 'outer', showXTicks: ticks, tickLength: 12, xAxisLabelGap: gap }, marimekkoDemoTable)
    }, { side, ticks, gap })
    await settled(page)
    const visible = await texts(page)
    const categories = visible.filter((item) => ['Смартфоны', 'Ноутбуки', 'Планшеты', 'Часы'].includes(item.text))
    expect(categories).toHaveLength(4)
    for (const label of categories) expect(Math.abs((side === 'left' ? label.x : label.x + label.width) - (side === 'left' ? 32 : 776)), `${side} ticks=${ticks} gap=${gap} ${JSON.stringify(label)}`).toBeLessThan(1)
  }
})

test('waterfall keeps numeric Y labels on the document line and exports the resolved axes', async ({ page }) => {
  await mount(page)
  await page.evaluate(async () => {
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    const names = ['США', 'Китай', 'Германия', 'Япония', 'Индия', 'Великобритания', 'Франция', 'Италия', 'Канада', 'Бразилия']
    renderConfig('waterfall', { canvasWidth: 800, xField: 'Страна', yField: 'ВВП', yFields: ['ВВП'], showXAxisTitle: false, showYAxisTitle: false, showValues: false, showLegend: false, showYTicks: true, tickLength: 12, xAxisLabelRotate: 'auto' }, { name: 'GDP', columns: ['Страна', 'ВВП'], rows: names.map((Страна, index) => ({ Страна, ВВП: 29 - index * 2 })) })
  })
  await settled(page)
  const visible = await texts(page)
  const yLabels = visible.filter((item) => /^\d+$/.test(item.text))
  expect(yLabels.length).toBeGreaterThan(2)
  for (const label of yLabels) expect(Math.abs(label.x - 32)).toBeLessThan(1)
  const download = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  await (await download).saveAs(`${output}/waterfall-countries-fit.svg`)
})

test('slope endpoints, ticks and leaders stay aligned with long series names', async ({ page }) => {
  await mount(page)
  await page.evaluate(async () => {
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    const columns = ['year', 'Торговая дебиторская задолженность и другие активы компании', 'Денежные средства и эквиваленты на конец финансового года']
    const rows = [{ year: 'FY2021', [columns[1]]: 1350000, [columns[2]]: 520000 }, { year: 'FY2025', [columns[1]]: 1100000, [columns[2]]: 1099990 }]
    renderConfig('slope', {
      canvasWidth: 760, canvasHeight: 650, xField: 'year', yField: columns[1], yFields: columns.slice(1),
      palette: ['#451982', '#c62279'], slopeXValues: [], seriesField: '', showXAxisTitle: false, showXTicks: true,
      yAxisMin: 0, yAxisMax: 2000000, yAxisStep: 500000,
    }, { name: 'Financial report', columns, rows })
  })
  await settled(page)
  const chart = page.locator('#chart-audit-host .chart-canvas-shell')
  const geometry = await chart.locator('svg').evaluate((svg) => {
    const axisLabel = [...svg.querySelectorAll('text')].find((el) => el.textContent === 'FY2025')!.getBoundingClientRect()
    const series = ['#451982', '#c62279'].map((color) => {
      const paths = [...svg.querySelectorAll<SVGPathElement>(`path[stroke="${color}"][fill="none"]`)]
      const path = paths.find((el) => el.getBoundingClientRect().width > 80)!
      const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM()!)
      const labels = [...svg.querySelectorAll(`text[fill="${color}"]`)].map((el) => ({ text: el.textContent, box: el.getBoundingClientRect() })).filter(({ box }) => box.x > end.x)
      const leader = paths.find((el) => {
        const { width, height } = el.getBoundingClientRect()
        return el !== path && width > 3 && height > 3 && width < 80
      })
      const start = leader && leader.getPointAtLength(0).matrixTransform(leader.getScreenCTM()!)
      return {
        tickOffset: Math.abs(end.x - (axisLabel.left + axisLabel.right) / 2),
        labelLeft: Math.min(...labels.map(({ box }) => box.left)) - end.x,
        labelRight: Math.max(...labels.map(({ box }) => box.right)),
        top: Math.min(...labels.map(({ box }) => box.top)), bottom: Math.max(...labels.map(({ box }) => box.bottom)),
        text: labels.map(({ text }) => text).join(''),
        leaderOffset: start ? Math.hypot(start.x - end.x, start.y - end.y) : null,
      }
    })
    return { right: svg.getBoundingClientRect().right, series }
  })
  for (const item of geometry.series) {
    expect(item.tickOffset).toBeLessThan(1)
    expect(item.labelLeft).toBeGreaterThan(6)
    expect(item.labelRight).toBeLessThan(geometry.right - 16)
  }
  expect(geometry.series[0].text).toContain('компании')
  expect(geometry.series[1].text).toContain('финансового')
  expect(geometry.series[0].bottom).toBeLessThan(geometry.series[1].top)
  const leaders = geometry.series.flatMap(({ leaderOffset }) => leaderOffset == null ? [] : [leaderOffset])
  expect(leaders.length).toBeGreaterThan(0)
  for (const offset of leaders) expect(offset).toBeLessThan(1)
})

test('slope and seasonal category labels use the shared fitting rule', async ({ page }) => {
  await mount(page)
  for (const kind of ['slope', 'seasonal-line']) for (const side of ['top', 'bottom']) {
    await page.evaluate(async ({ kind, side }) => {
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      const { auditFixture } = await import('/src/test-fixtures/chartAudit.ts')
      const { getChartPlugin } = await import('/src/core/chartRegistry.ts')
      const fixture = auditFixture(kind)
      const source = getChartPlugin(kind).compile(fixture.table, fixture.config)
      const categories = source.plot.kind === 'slope' ? source.plot.positions : source.plot.categories
      const overrides = Object.fromEntries(categories.map((category) => [category.coordinate, 'Великобритания — начало наблюдений']))
      renderConfig(kind, { canvasWidth: 460, canvasHeight: 900, xAxisPosition: side, showXAxisTitle: false, showYAxisTitle: false, showYAxisLabels: false, showValues: false, showLegend: false, showDirectLabels: false, xAxisLabelRotate: 0, xAxisLabelOverflow: 'wrap', categoryLabelOverrides: { x: overrides } })
    }, { kind, side })
    await settled(page)
    const labels = (await texts(page)).filter((item) => item.text === 'Великобритания — начало наблюдений')
    expect(labels.length, kind).toBeGreaterThan(0)
    for (const label of labels) expect(label.height, kind).toBeGreaterThan(label.width * 2)
    expect((await texts(page)).filter((item) => item.outside), kind).toEqual([])
  }
})
