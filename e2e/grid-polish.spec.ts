import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('aligned panels keep equal plots and editable annotation frames without a phantom period series', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1100 })
  await page.goto('/editor')
  const project = await page.evaluate(async () => {
    const { createDefaultChartConfig } = await import('/src/entities/chart/model/defaultChartConfig.ts')
    const { DEFAULT_MULTIPLES_SETTINGS } = await import('/src/features/editor/model/multiples.ts')
    const { serializeProject } = await import('/src/features/projects/project.ts')
    const config = { ...createDefaultChartConfig(), kind: 'line' as const, xField: 'Period', yField: 'Value', yFields: ['Period', 'Value'], canvasWidth: 1400, canvasHeight: 700, title: '', subtitle: '', note: '', source: '', showXAxisTitle: false, showYAxisTitle: false, showLegend: false }
    const panels = Array.from({ length: 4 }, (_, i) => ({ id: String(i), config: { ...config, title: `Панель ${i + 1}`, annotations: i === 3 ? [{ id: 'text', x: 10, y: 90, width: 900, fontFamily: config.titleText.fontFamily, fontSize: 14, textAlign: 'left' as const, backgroundColor: 'transparent', borderColor: 'transparent', fragments: [{ id: 'f', text: 'Текст аннотации', color: '#202027', bold: false, italic: false }] }] : [] } }))
    return serializeProject({ format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), step: 'design', multiplesMode: true, table: { name: 'grid.csv', columns: ['Period', 'Value'], rows: [{ Period: 2000, Value: 30000 }, { Period: 2010, Value: 60000 }, { Period: 2020, Value: 75000 }] }, types: { Period: 'number', Value: 'number' }, config: { ...config, multiples: { ...DEFAULT_MULTIPLES_SETTINGS, columns: 4, rows: 1, gap: 24, panels } } })
  })
  await expect(page.getByLabel('Открыть файл проекта', { exact: true })).toBeEnabled()
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'grid.viiiz', mimeType: 'application/json', buffer: Buffer.from(project) })
  const cells = page.locator('.multiples-cell')
  await expect(cells).toHaveCount(4)
  for (const cell of await cells.all()) await expect(cell.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  const widths = await cells.evaluateAll((cells) => cells.map((cell) => Math.max(...[...cell.querySelectorAll('svg path[stroke="#d9d7df"]')].map((path) => path.getBoundingClientRect().width))))
  expect(widths[0]).toBeGreaterThan(100)
  for (const width of widths) expect(width).toBeCloseTo(widths[0], 0)
  const cellWidths = await cells.evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().width))
  expect(cellWidths[0]).toBeGreaterThan(cellWidths[1])
  for (const cell of (await cells.all()).slice(1)) {
    const rightGap = await cell.evaluate((cell) => {
      const paths = [...cell.querySelectorAll('svg path[stroke="#d9d7df"]')].map((path) => path.getBoundingClientRect())
      return cell.getBoundingClientRect().right - Math.max(...paths.map((rect) => rect.right))
    })
    expect(rightGap).toBeLessThan(24)
  }
  for (const cell of await cells.all()) {
    const categoryLabels = await cell.locator('svg text').filter({ hasText: /^2\s0\d0$/ }).evaluateAll((labels) => labels.map((label) => {
      const bounds = label.getBoundingClientRect(), shell = label.closest('.chart-canvas-shell')!.getBoundingClientRect()
      return bounds.left >= shell.left && bounds.right <= shell.right
    }))
    expect(categoryLabels).toHaveLength(3)
    expect(categoryLabels.every(Boolean)).toBe(true)
  }
  await page.getByRole('button', { name: 'Выбрать график 4: Панель 4', exact: true }).click()
  await cells.nth(3).locator('.annotation-display').click()
  const annotation = cells.nth(3).locator('.canvas-annotation.selected')
  const frame = (await annotation.boundingBox())!
  const shell = (await cells.nth(3).locator('.chart-canvas-shell').boundingBox())!
  expect(frame.x).toBeGreaterThanOrEqual(shell.x)
  expect(frame.x + frame.width).toBeLessThanOrEqual(shell.x + shell.width)
  const right = annotation.getByRole('button', { name: 'Ширина аннотации: правый край', exact: true })
  await expect(right).toBeVisible()
  const handle = (await right.boundingBox())!
  expect(handle.x + handle.width / 2).toBeGreaterThan(frame.x + frame.width)
  expect(handle.x + handle.width / 2 - frame.x - frame.width).toBeLessThanOrEqual(6)
  expect(handle.x + handle.width).toBeLessThanOrEqual(shell.x + shell.width + 1)
  await right.focus()
  await right.press('ArrowLeft')
  await expect.poll(async () => (await annotation.boundingBox())!.width).toBeLessThan(frame.width - 5)
  await page.keyboard.press('Escape')
  await page.getByRole('tab', { name: 'Линия', exact: true }).click()
  await expect(page.locator('.settings-panel')).not.toContainText('Period')
  const plot = (await cells.nth(3).locator('.chart-canvas-shell').boundingBox())!
  await page.mouse.move(plot.x + plot.width / 2, plot.y + plot.height / 2)
  const tooltip = page.locator('.chart-tooltip:visible')
  await expect(tooltip).toContainText('Value')
  await expect(tooltip).not.toContainText('Period')
  await page.mouse.move(0, 0)
  await page.locator('.stage').screenshot({ path: '/tmp/viiiz-grid-polish.png' })
  await page.locator('.export-menu > summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG', exact: true }).click()
  const svg = await readFile((await (await download).path())!, 'utf8')
  const exportedWidths = await page.evaluate((svg) => [...new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll('path[stroke="#d9d7df"]')].flatMap((path) => {
    const points = path.getAttribute('d')?.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []
    return points.length === 4 && points[1] === points[3] && Math.abs(points[2] - points[0]) > 100 ? [Math.abs(points[2] - points[0])] : []
  }), svg)
  expect(exportedWidths.length).toBeGreaterThanOrEqual(4)
  expect(Math.max(...exportedWidths) - Math.min(...exportedWidths)).toBeLessThan(0.01)
})

test('mixed charts align in two rows before and after canvas resize and export', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1100 })
  await page.goto('/editor')
  const project = await page.evaluate(async () => {
    const { createDefaultChartConfig } = await import('/src/entities/chart/model/defaultChartConfig.ts')
    const { DEFAULT_MULTIPLES_SETTINGS } = await import('/src/features/editor/model/multiples.ts')
    const { serializeProject } = await import('/src/features/projects/project.ts')
    const base = {
      ...createDefaultChartConfig(), xField: 'Год', yField: 'Индекс', yFields: ['Индекс'],
      canvasWidth: 1000, canvasHeight: 670, title: '', subtitle: '', note: '', source: '',
      showXAxisTitle: false, showYAxisTitle: false, showLegend: false, showXTicks: true,
      xAxisStep: 2, dateAxisStepUnit: 'year' as const, dateLabelFormat: 'year-full' as const,
    }
    const panels = (['line', 'area', 'bar', 'spline'] as const).map((kind, i) => ({
      id: String(i), config: { ...base, kind, title: i === 2 ? 'Панель с заголовком' : '' },
    }))
    const table = { name: 'mixed.csv', columns: ['Год', 'Индекс'], rows: Array.from({ length: 9 }, (_, i) => ({ Год: new Date(2000 + i, 0, 1), Индекс: 43000 + i * 4000 })) }
    const config = { ...base, multiples: { ...DEFAULT_MULTIPLES_SETTINGS, columns: 2, rows: 2, gap: 24, panels, sharedXScale: true, valueMin: 40000, valueMax: 82000, valueStep: 10000 } }
    return serializeProject({ format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), step: 'design', multiplesMode: true, table, types: { Год: 'date', Индекс: 'number' }, config })
  })
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'mixed.viiiz', mimeType: 'application/json', buffer: Buffer.from(project) })
  const cells = page.locator('.multiples-cell .chart-canvas-shell')
  const measure = async () => {
    await expect(cells).toHaveCount(4)
    for (const cell of await cells.all()) await expect(cell).toHaveAttribute('data-render-status', 'settled')
    return cells.evaluateAll((shells) => shells.map((shell) => {
      const chart = shell.querySelector('.chart-canvas svg')!
      const grid = [...chart.querySelectorAll<SVGPathElement>('path[stroke="#d9d7df"]')].map((line) => line.getBoundingClientRect()).filter((line) => line.width > 100 && line.height < 2)
      const firstYear = [...chart.querySelectorAll('text')].find((label) => label.textContent === '2000')!.getBoundingClientRect()
      const yearCenter = firstYear.left + firstYear.width / 2
      const ticks = [...chart.querySelectorAll<SVGPathElement>('path')].map((path) => path.getBoundingClientRect()).filter((tick) => tick.width < 1 && tick.height > 2 && tick.height < 12 && Math.abs(tick.bottom - firstYear.top) < 17)
      const rows = [...new Set(grid.map((line) => line.top))].sort((a, b) => a - b)
      return {
        gridGaps: rows.slice(1).map((y, index) => y - rows[index]),
        left: Math.min(...grid.map((line) => line.left)),
        top: Math.min(...grid.map((line) => line.top)),
        bottom: Math.max(...grid.map((line) => line.bottom)),
        width: Math.max(...grid.map((line) => line.width)),
        labelOffset: Math.min(...ticks.map((tick) => Math.abs(tick.left - yearCenter))),
      }
    }))
  }
  for (const resize of [false, true]) {
    if (resize) {
      await page.getByRole('separator', { name: 'Ширина области графика', exact: true }).press('ArrowLeft')
      await page.getByRole('separator', { name: 'Высота области графика', exact: true }).press('ArrowDown')
      await expect(page.locator('.multiples-paper')).toHaveCSS('width', '990px')
      await expect(page.locator('.multiples-paper')).toHaveCSS('height', '680px')
    }
    const plots = await measure()
    await expect(cells.first().locator('svg text').filter({ hasText: /^82\s000$/ })).toHaveCount(0)
    await expect(cells.first().locator('svg text').filter({ hasText: /^80\s000$/ })).toBeVisible()
    for (const { gridGaps } of plots) {
      expect(gridGaps).toHaveLength(3)
      expect(Math.max(...gridGaps) - Math.min(...gridGaps)).toBeLessThan(2)
    }
    for (const index of [0, 2]) {
      expect(Math.abs(plots[index].top - plots[index + 1].top)).toBeLessThan(2)
      expect(Math.abs(plots[index].bottom - plots[index + 1].bottom)).toBeLessThan(2)
    }
    for (const index of [0, 1]) expect(Math.abs(plots[index].left - plots[index + 2].left)).toBeLessThan(2)
    expect(Math.max(...plots.map(({ width }) => width)) - Math.min(...plots.map(({ width }) => width))).toBeLessThan(2)
    expect(Math.max(...plots.map(({ labelOffset }) => labelOffset))).toBeLessThan(2)
  }
  await page.locator('.export-menu > summary').click()
  const svgDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG', exact: true }).click()
  const svg = await readFile((await (await svgDownload).path())!, 'utf8')
  expect(svg).not.toMatch(/>82(?:\s|&#160;|&#8239;)000</)
  const exported = await page.evaluate((text) => {
    const document = new DOMParser().parseFromString(text, 'image/svg+xml')
    return [...document.querySelectorAll('svg[x][y]')].map((panel) => {
      const lines = [...panel.querySelectorAll('path[stroke="#d9d7df"]')].flatMap((path) => {
        const points = path.getAttribute('d')?.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []
        return points.length === 4 && points[1] === points[3] && Math.abs(points[2] - points[0]) > 100 ? [{ y: points[1], width: Math.abs(points[2] - points[0]) }] : []
      })
      const rows = [...new Set(lines.map(({ y }) => y))].sort((a, b) => a - b)
      return { width: Math.max(...lines.map(({ width }) => width)), gaps: rows.slice(1).map((y, index) => y - rows[index]) }
    })
  }, svg)
  expect(exported).toHaveLength(4)
  for (const { gaps } of exported) {
    expect(gaps).toHaveLength(3)
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(2)
  }
  const widths = exported.map(({ width }) => width)
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(2)
  const pngButton = page.getByRole('button', { name: 'Скачать PNG', exact: true })
  if (!await pngButton.isVisible()) await page.locator('.export-menu > summary').click()
  const pngDownload = page.waitForEvent('download')
  await pngButton.click()
  const png = await readFile((await (await pngDownload).path())!)
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1980, 1360])
})
