import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('direct label leaders survive repainting the hovered line and match the export', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('line', {
      xField: 'Год', yField: 'Первый', yFields: ['Первый', 'Второй', 'Третий'],
      showDirectLabels: true, showLegend: false, showValues: false, directLabelLineWidth: 4.5,
    }, { name: 'Close endpoints', columns: ['Год', 'Первый', 'Второй', 'Третий'], rows: [
      { Год: 2021, Первый: 5, Второй: 0, Третий: 20 },
      { Год: 2022, Первый: 10, Второй: 0, Третий: 22 },
      { Год: 2023, Первый: 20, Второй: 0, Третий: 20 },
      { Год: 2024, Первый: 15, Второй: 15.1, Третий: 15.2 },
    ] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const leaders = canvas.locator('svg path[stroke-width="4.5"], svg polyline[stroke-width="4.5"]')
  await expect(leaders).not.toHaveCount(0)
  const expected = await leaders.count()
  const point = await canvas.locator('svg').evaluate((svg) => {
    const path = [...svg.querySelectorAll('path')].find((item) => Number(item.getAttribute('stroke-width')) === 3 && item.getTotalLength() > 100)!
    const point = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!)
    return { x: point.x, y: point.y }
  })
  const revision = await canvas.getAttribute('data-render-revision')
  await page.mouse.move(point.x, point.y)
  await expect(canvas).not.toHaveAttribute('data-render-revision', revision!)
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(leaders).toHaveCount(expected)
  const download = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  const svg = await readFile(await (await download).path()!, 'utf8')
  const exportedCount = await page.evaluate((source) => new DOMParser().parseFromString(source, 'image/svg+xml').querySelectorAll('path[stroke-width="4.5"], polyline[stroke-width="4.5"]').length, svg)
  expect(exportedCount).toBe(expected)
})

test('bubble size legend draws in front of grid lines and bubbles on canvas and export', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('bubble', {
      xField: 'Год', yField: 'Значение', yFields: ['Значение'], scatterSizeField: 'Размер',
      scatterSizeLegend: true, scatterSizeLegendTitle: 'Легенда размеров',
      showHorizontalGrid: true, showVerticalGrid: true, gridColor: '#55515e', palette: ['#db5a5a'],
    }, { name: 'Bubble legend', columns: ['Год', 'Значение', 'Размер'], rows: [
      { Год: 2020, Значение: 4, Размер: 100 }, { Год: 2021, Значение: 3, Размер: 10 },
    ] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const precedingPlotLayers = (svg: Element) => {
    const title = [...svg.querySelectorAll('text')].find((label) => label.textContent === 'Легенда размеров')!
    return ['path[stroke="#55515e"]', 'path[fill="#db5a5a"]'].map((selector) => {
      const shape = svg.querySelector(selector)!
      return Boolean(shape.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING)
    })
  }
  expect(await canvas.locator('.chart-canvas svg').evaluate(precedingPlotLayers)).toEqual([true, true])
  const download = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  const svg = await readFile(await (await download).path()!, 'utf8')
  const parsed = await page.evaluateHandle((source) => new DOMParser().parseFromString(source, 'image/svg+xml').documentElement, svg)
  expect(await parsed.evaluate(precedingPlotLayers)).toEqual([true, true])
  await parsed.dispose()
})

test('axis tooltip shows series values over an annotation area', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('line', {
      xField: 'Год', yField: 'Выручка', yFields: ['Выручка', 'Заказы'], showValues: false,
      decorations: [{ id: 'highlight', type: 'area', x: 0, y: 0, width: 1, height: 1, fitToPlot: true, fitToPlotWidth: true, color: '#1923e3', opacity: .15, lineWidth: 0, lineType: 'solid' }],
    }, { name: 'Показатели', columns: ['Год', 'Выручка', 'Заказы'], rows: [
      { Год: 2021, Выручка: 70, Заказы: 40 }, { Год: 2022, Выручка: 80, Заказы: 35 }, { Год: 2023, Выручка: 85, Заказы: 30 },
    ] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const area = canvas.locator('svg path[fill="#1923e3"]')
  await expect(area).toBeVisible()
  const box = (await area.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const tooltip = page.locator('.chart-tooltip:visible')
  await expect(tooltip).toContainText('Выручка')
  await expect(tooltip).toContainText('80')
  await expect(tooltip).toContainText('Заказы')
  await expect(tooltip).toContainText('35')
  await expect(tooltip).not.toContainText('decoration-')
})

for (const side of ['left', 'right'] as const) for (const kind of ['line', 'spline', 'step-line', 'area', 'stacked-area', 'moving-average-line'] as const) {
  test(`${kind} keeps ${side} direct series names on hover and suppresses tooltips outside the plot`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
    await page.goto('/editor')
    await page.evaluate(async ({ kind, side }) => {
      await import('/src/index.css'); await import('/src/App.css')
      const fixture = await import('/src/test-fixtures/chartAudit.browser.tsx')
      fixture.renderConfig(kind, { yAxisPosition: side === 'left' ? 'right' : 'left', xField: 'Год', yField: 'Индия', yFields: ['Индия', 'Пакистан'], movingAverageWindow: 2, showDirectLabels: true, showLegend: false, showValues: false }, {
        name: 'legend', columns: ['Год', 'Индия', 'Пакистан'], rows: [
          { Год: 2021, Индия: 70, Пакистан: 40 }, { Год: 2022, Индия: 80, Пакистан: 75 }, { Год: 2023, Индия: 85, Пакистан: 35 }, { Год: 2024, Индия: 87.37, Пакистан: 10 }, { Год: 2025, Индия: null, Пакистан: null },
        ],
      })
    }, { kind, side })
    const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    const name = canvas.locator('svg text').filter({ hasText: /^Индия$/ }).first()
    await expect(name).toBeVisible()
    const line = await canvas.locator('svg').evaluate((svg) => {
      const path = [...svg.querySelectorAll<SVGGeometryElement>('path')].find((path) => path.getAttribute('stroke')?.startsWith('#') && Number(path.getAttribute('stroke-width')) >= 2 && Number(path.getAttribute('opacity') ?? 1) > 0 && path.getTotalLength() > 100)!
      const point = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!)
      return { x: point.x, y: point.y }
    })
    await page.mouse.move(line.x, line.y)
    await expect(name).toBeVisible()
    await expect(canvas.locator('svg text').filter({ hasText: /^87,37$/ })).toHaveCount(0)
    const box = (await name.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await expect(name).toBeVisible()
    await expect(page.locator('.chart-tooltip:visible')).toHaveCount(0)
    await expect(canvas.locator('svg text').filter({ hasText: /^87,37$/ })).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

for (const position of ['top', 'bottom', 'left', 'right'] as const) {
  test(`ordinary legend at ${position} never opens a data tooltip`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
    await page.goto('/editor')
    await page.evaluate(async (position) => {
      await import('/src/index.css'); await import('/src/App.css')
      const fixture = await import('/src/test-fixtures/chartAudit.browser.tsx')
      fixture.renderConfig('line', { showDirectLabels: false, showLegend: true, showValues: false, legendPosition: position, seriesStyles: { Значение: { legendLabel: 'Ряд в легенде' } } })
    }, position)
    const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    const name = canvas.locator('svg text').filter({ hasText: /^Ряд в легенде$/ })
    const box = (await name.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await expect(name).toBeVisible()
    await expect(page.locator('.chart-tooltip:visible')).toHaveCount(0)
  })
}

test('dense direct labels stay separated and forced leaders have the chosen thickness', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  for (const kind of ['area', 'marimekko', 'butterfly', 'dumbbell', 'dot-plot'] as const) {
    await page.evaluate(async (kind) => {
      await import('/src/index.css')
      await import('/src/App.css')
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      renderConfig(kind, { xField: 'Период', yField: 'Первый', yFields: ['Первый', 'Второй'], dumbbellStartField: 'Первый', dumbbellEndField: 'Второй',
        butterflyLeftFields: ['Первый'], butterflyRightFields: ['Второй'], showDirectLabels: true, showLegend: false, showValues: false,
        showDirectLabelLines: true, directLabelLineWidth: 4.5, yAxisPosition: 'left', dumbbellOrientation: 'horizontal', barOrientation: 'vertical' }, {
        name: 'Close series', columns: ['Период', 'Первый', 'Второй'],
        rows: [{ Период: 'Начало', Первый: 50, Второй: 51 }, { Период: 'Конец', Первый: 60, Второй: 60.1 }],
      })
    }, kind)
    const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    const first = canvas.locator('svg text').filter({ hasText: /^Первый$/ })
    const second = canvas.locator('svg text').filter({ hasText: /^Второй$/ })
    await expect(first, kind).toBeVisible()
    await expect(second, kind).toBeVisible()
    const a = (await first.boundingBox())!, b = (await second.boundingBox())!
    const overlaps = Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x)
      && Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y)
    expect(overlaps, kind).toBe(false)
    await expect(canvas.locator('svg path[stroke-width="4.5"], svg polyline[stroke-width="4.5"]'), kind).toHaveCount(2)
  }
})

test('leaving one plot for another in a grid clears the previous tooltip', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({
    name: 'panels.csv', mimeType: 'text/csv', buffer: Buffer.from('Период,Первый,Второй\n2020,15,32\n2021,18,27\n2022,23,16'),
  })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Сетка графиков', exact: true }).click()
  await page.getByRole('button', { name: '1 колонка, 3 ряда', exact: true }).click()
  for (const index of [1, 2]) {
    await page.getByRole('button', { name: `Добавить график в ячейку ${index}` }).click()
    await page.getByRole('button', { name: 'Линия', exact: true }).click()
  }
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  const panels = page.locator('.multiples-cell .chart-canvas-shell[data-render-status="settled"][data-chart-kind="line"]')
  await expect(panels).toHaveCount(2)
  for (const [index, panel] of (await panels.all()).entries()) {
    await page.getByRole('button', { name: new RegExp(`^Выбрать график ${index + 1}:`) }).click()
    await expect(panel).toHaveAttribute('data-render-status', 'settled')
    const point = await panel.locator('svg').evaluate((svg) => {
      const line = [...svg.querySelectorAll('path')].find((path) => Number(path.getAttribute('stroke-width')) >= 2 && path.getAttribute('fill') === 'none' && path.getTotalLength() > 100)!
      const point = line.getPointAtLength(line.getTotalLength() / 2).matrixTransform(line.getScreenCTM()!)
      return { x: point.x, y: point.y }
    })
    await page.mouse.move(point.x, point.y)
    await expect(page.locator('.chart-tooltip:visible')).toHaveCount(1)
  }
  await page.mouse.move(5, 5)
  await expect(page.locator('.chart-tooltip:visible')).toHaveCount(0)
})

test('ranking labels only draw leaders on request and attach to their own end', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  for (const showDirectLabelLines of [false, true]) {
    await page.evaluate(async (showDirectLabelLines) => {
      await import('/src/index.css')
      await import('/src/App.css')
      const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
      renderConfig('bump', { xField: 'Year', yField: 'Alpha', yFields: ['Alpha', 'Beta'],
        bumpMode: 'value', bumpShowStartLabels: true, showDirectLabels: true, showDirectLabelLines, directLabelLineWidth: 4.5,
        yAxisMin: 1, yAxisMax: 2, yAxisPosition: 'left',
      }, { name: 'Rank', columns: ['Year', 'Alpha', 'Beta'], rows: [
        { Year: 2020, Alpha: 1, Beta: 2 }, { Year: 2021, Alpha: 2, Beta: 1 }, { Year: 2022, Alpha: 2, Beta: 1 },
      ] })
    }, showDirectLabelLines)
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    await expect(canvas.locator('svg text').filter({ hasText: /^Alpha$/ })).toHaveCount(2)
    const leaders = canvas.locator('svg path[stroke-width="4.5"], svg polyline[stroke-width="4.5"]')
    await expect(leaders).toHaveCount(showDirectLabelLines ? 4 : 0)
    if (showDirectLabelLines) {
      const spans = await leaders.evaluateAll((lines) => lines.map((line) => {
        const { width, height } = line.getBoundingClientRect()
        return { width, height }
      }))
      expect(Math.max(...spans.map(({ width }) => width))).toBeLessThan(80)
      expect(Math.max(...spans.map(({ height }) => height))).toBeLessThan(2)
    }
  }
})

test('ranking wraps long names and keeps their leaders on a narrow canvas', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('bump', { canvasWidth: 420, canvasHeight: 540, xField: 'Year', yField: 'Alpha', yFields: ['Alpha', 'Beta', 'Gamma'],
      bumpMode: 'rank', bumpShowStartLabels: true, showDirectLabels: true, showValues: false, showDirectLabelLines: true, directLabelLineWidth: 4.5,
      seriesStyles: { Alpha: { legendLabel: 'Объединённая команда' }, Beta: { legendLabel: 'Северная сборная' }, Gamma: { legendLabel: 'Юг' } },
    }, { name: 'Rank', columns: ['Year', 'Alpha', 'Beta', 'Gamma'], rows: [
      { Year: 2020, Alpha: 1, Beta: 1, Gamma: 3 }, { Year: 2021, Alpha: 2, Beta: 3, Gamma: 1 }, { Year: 2022, Alpha: 3, Beta: 1, Gamma: 1 },
    ] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(canvas.locator('svg text').filter({ hasText: /^Объединённая$/ })).toHaveCount(2)
  await expect(canvas.locator('svg text').filter({ hasText: /^команда$/ })).toHaveCount(2)
  const leaders = canvas.locator('svg path[stroke-width="4.5"], svg polyline[stroke-width="4.5"]')
  await expect(leaders).toHaveCount(6)
  const widths = await leaders.evaluateAll((lines) => lines.map((line) => line.getBoundingClientRect().width))
  expect(Math.max(...widths)).toBeLessThan(28)
  const labels = await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).textBounds())
  expect(labels.filter((label) => label.outside)).toEqual([])
  const names = labels.filter(({ text }) => /^(Объединённая|команда|Северная|сборная|Юг)$/.test(text))
  for (const left of [true, false]) {
    const lines = names.filter(({ x }) => (x < 210) === left).sort((a, b) => a.y - b.y)
    expect(lines).toHaveLength(5)
    for (let i = 1; i < lines.length; i++) expect(lines[i].y).toBeGreaterThanOrEqual(lines[i - 1].y + lines[i - 1].height - 1)
  }
  await canvas.screenshot({ path: '/tmp/viiiz-narrow-ranking.png' })
})
