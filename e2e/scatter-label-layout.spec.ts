import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('automatic scatter labels stay inside the plot and avoid each other in preview and SVG', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  const plot = await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    const { auditFixture } = await import('/src/test-fixtures/chartAudit.ts')
    const { getChartPlugin } = await import('/src/core/chartRegistry.ts')
    const { resolveNativeScene } = await import('/src/features/chart-renderer/echarts/renderScene.ts')
    const rows = [[0, 50], [2, 51], [30, 25], [31, 26], [32, 27], [45, 65], [46, 66], [60, 15], [70, 80], [85, 40], [98, 75], [100, 76]].map(([x, y], index) => ({ x, y, name: `Точка ${String(index).padStart(2, '0')}` }))
    const table = { name: 'Labels', columns: ['x', 'y', 'name'], rows }
    const patch = { xField: 'x', yField: 'y', yFields: ['y'], scatterLabelField: 'name', scatterShowLabels: true, scatterLabelPosition: 'auto' as const, xAxisMin: '0', xAxisMax: '100', yAxisMin: 0, yAxisMax: 100, showLegend: false, seriesStyles: {} }
    const config = { ...auditFixture('scatter').config, ...patch, autoFitCanvas: false }
    renderConfig('scatter', patch, table)
    return resolveNativeScene(getChartPlugin('scatter').compile(table, config)).geometry.plot
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const measured = await canvas.locator('svg').evaluate((svg: SVGSVGElement, plot) => {
    const matrix = svg.getScreenCTM()!
    const bounds = { left: matrix.e + plot.x * matrix.a, top: matrix.f + plot.y * matrix.d, right: matrix.e + (plot.x + plot.width) * matrix.a, bottom: matrix.f + (plot.y + plot.height) * matrix.d }
    const labels = [...svg.querySelectorAll('text')].filter((node) => node.textContent?.startsWith('Точка') && getComputedStyle(node).visibility !== 'hidden' && Number(getComputedStyle(node).opacity) > 0).map((node) => { const rect = node.getBoundingClientRect(); return { text: node.textContent, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom } })
    return { bounds, labels }
  }, plot)
  expect(measured.labels.length).toBeGreaterThanOrEqual(6)
  for (const [index, label] of measured.labels.entries()) {
    expect(label.left, JSON.stringify(label)).toBeGreaterThanOrEqual(measured.bounds.left - 1)
    expect(label.right).toBeLessThanOrEqual(measured.bounds.right + 1)
    expect(label.top).toBeGreaterThanOrEqual(measured.bounds.top - 1)
    expect(label.bottom).toBeLessThanOrEqual(measured.bounds.bottom + 1)
    for (const other of measured.labels.slice(index + 1)) expect(label.left < other.right && label.right > other.left && label.top < other.bottom && label.bottom > other.top).toBe(false)
  }
  const download = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  const exported = await readFile((await (await download).path())!, 'utf8')
  for (const label of measured.labels) expect(exported).toContain(label.text)
})

test('a manually chosen scatter label side is preserved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  const plot = await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    const { auditFixture } = await import('/src/test-fixtures/chartAudit.ts')
    const { getChartPlugin } = await import('/src/core/chartRegistry.ts')
    const { resolveNativeScene } = await import('/src/features/chart-renderer/echarts/renderScene.ts')
    const table = { name: 'Labels', columns: ['x', 'y', 'name'], rows: [{ x: 50, y: 50, name: 'Ручная подпись' }] }
    const patch = { xField: 'x', yField: 'y', yFields: ['y'], scatterLabelField: 'name', scatterShowLabels: true, scatterLabelPosition: 'left' as const, xAxisMin: '0', xAxisMax: '100', yAxisMin: 0, yAxisMax: 100, showLegend: false, seriesStyles: {} }
    const config = { ...auditFixture('scatter').config, ...patch, autoFitCanvas: false }
    renderConfig('scatter', patch, table)
    return resolveNativeScene(getChartPlugin('scatter').compile(table, config)).geometry.plot
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const geometry = await canvas.locator('svg').evaluate((svg: SVGSVGElement, plot) => {
    const matrix = svg.getScreenCTM()!
    const label = [...svg.querySelectorAll('text')].find((node) => node.textContent === 'Ручная подпись')!.getBoundingClientRect()
    return { left: label.left, right: label.right, plotLeft: matrix.e + plot.x * matrix.a, pointX: matrix.e + (plot.x + plot.width / 2) * matrix.a }
  }, plot)
  expect(geometry.left).toBeGreaterThanOrEqual(geometry.plotLeft - 1)
  expect(geometry.right).toBeLessThan(geometry.pointX)
})
