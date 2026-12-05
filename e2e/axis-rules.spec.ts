import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

for (const kind of ['histogram', 'horizontal-bar', 'violinplot'] as const) {
  test(`${kind}: axis rules are single straight strokes that do not touch labels`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
    await page.goto('/editor')
    await page.evaluate(async (kind) => {
      await import('/src/index.css')
      await import('/src/App.css')
      const fixture = await import('/src/test-fixtures/chartAudit.browser.tsx')
      fixture.renderConfig(kind, { showValues: false, showXAxisLine: true, showYAxisLine: true, showXAxisTitle: false, showYAxisTitle: false, axisLineColor: '#123456', axisLineWidth: 1 })
    }, kind)
    const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    await page.evaluate(() => document.fonts.ready)
    const geometry = await canvas.locator('.chart-canvas svg').evaluate((svg) => {
      const painted = [...svg.querySelectorAll<SVGPathElement>('path')].filter((path) => path.getAttribute('stroke') === '#123456' && Number(getComputedStyle(path).strokeOpacity) > 0 && Number(getComputedStyle(path).opacity) > 0)
      const rules = painted.filter((path) => path.getTotalLength() > 100)
      const labels = [...svg.querySelectorAll('text')].filter((text) => text.textContent?.trim()).map((text) => ({ text: text.textContent, rect: text.getBoundingClientRect() }))
      return {
        count: rules.length,
        shortStrokes: painted.filter((path) => path.getTotalLength() > 8 && path.getTotalLength() < 30).length,
        straight: rules.every((path) => { const box = path.getBBox(); return box.width === 0 || box.height === 0 }),
        collisions: rules.flatMap((path) => {
          const rule = path.getBoundingClientRect()
          return labels.filter(({ rect }) => rule.left < rect.right && rule.right > rect.left && rule.top < rect.bottom && rule.bottom > rect.top).map(({ text }) => text)
        }),
      }
    })
    expect(geometry.count).toBe(2)
    expect(geometry.shortStrokes).toBe(0)
    expect(geometry.straight).toBe(true)
    expect(geometry.collisions).toEqual([])
    await canvas.screenshot({ path: `/tmp/viiiz-axis-rules-${kind}.png` })
  })
}

for (const mode of ['line-left', 'line-right-top', 'dual-above', 'dual-outside'] as const) test(`${mode}: baseline matches full grid width and exports without extra axis fragments`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  const file = await page.evaluate(async (mode) => {
    const { createDefaultChartConfig } = await import('/src/entities/chart/model/defaultChartConfig.ts')
    const { serializeProject } = await import('/src/features/projects/project.ts')
    const dual = mode.startsWith('dual')
    const config = { ...createDefaultChartConfig(), kind: dual ? 'dual-axis' as const : 'line' as const, xField: 'year', yField: 'value', yFields: ['value', 'other'], canvasWidth: 1000, canvasHeight: 600, subtitle: '', source: '', note: '', showLegend: false, showYTicks: true, showXAxisLine: true, showYAxisLine: false, showZeroLine: false, axisLineColor: '#404060', axisLineWidth: 2, gridColor: '#d9d9d9', gridWidth: 1, yAxisMin: -20000, yAxisMax: 40000, yAxisStep: 20000, valueAxisLabelPlacement: mode === 'dual-outside' ? 'outside' as const : 'above-grid' as const, yAxisPosition: mode === 'line-right-top' ? 'right' as const : 'left' as const, xAxisPosition: mode === 'line-right-top' ? 'top' as const : 'bottom' as const,
      ...(dual ? { dualAxis: { left: { type: 'bar' as const, stacking: 'none' as const, interpolation: 'linear' as const }, right: { type: 'line' as const, stacking: 'none' as const, interpolation: 'linear' as const }, tickAlignment: mode === 'dual-outside' ? 'independent' as const : 'aligned' as const, gridSide: 'left' as const, matchColors: false, legendSideLabels: false } } : {}) }
    const table = { name: 'axis.csv', columns: ['year', 'value', 'other'], rows: [2021, 2022, 2023, 2024, 2025].map((year, index) => ({ year: new Date(year, 0, 1), value: index * 1000, other: 5000 + index * 3000 })) }
    return serializeProject({ format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), table, types: { year: 'date', value: 'number', other: 'number' }, config, step: 'design', multiplesMode: false })
  }, mode)
  await expect(page.getByLabel('Открыть файл проекта', { exact: true })).toBeEnabled()
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'axis.viiiz', mimeType: 'application/json', buffer: Buffer.from(file) })
  const canvas = page.locator('.canvas-paper .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const geometry = await canvas.locator('.chart-canvas svg').evaluate((svg) => {
    const paths = [...svg.querySelectorAll<SVGPathElement>('path')].filter((path) => Number(getComputedStyle(path).strokeOpacity) > 0 && Number(getComputedStyle(path).opacity) > 0)
    const baselines = paths.filter((path) => path.getAttribute('stroke') === '#404060' && path.getBBox().width > 100 && path.getBBox().height === 0)
    const baseline = baselines[0], box = baseline.getBBox()
    return { count: baselines.length, path: baseline.getAttribute('d'), gridMatches: paths.filter((path) => path.getAttribute('stroke') === '#d9d9d9' && path.getBBox().width > 100).every((path) => { const grid = path.getBBox(); return Math.abs(grid.x - box.x) < 1 && Math.abs(grid.width - box.width) < 1 }),
      fragments: paths.filter((path) => { const tick = path.getBBox(); return path.getAttribute('stroke') === '#404060' && tick.height === 0 && tick.width > 0 && tick.width < 100 && Math.abs(tick.y - box.y) <= 1 }).length }
  })
  expect(geometry.count).toBe(1)
  expect(geometry.gridMatches).toBe(true)
  expect(geometry.fragments).toBe(0)
  const area = (await canvas.boundingBox())!
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2)
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const intact = await canvas.locator('.chart-canvas svg').evaluate((svg, path) => {
    const strokes = [...svg.querySelectorAll<SVGPathElement>('path')].filter((item) => item.getAttribute('stroke') === '#404060' && Number(getComputedStyle(item).strokeOpacity) > 0 && Number(getComputedStyle(item).opacity) > 0)
    const baseline = strokes.find((item) => item.getAttribute('d') === path)
    if (!baseline) return false
    const box = baseline.getBBox()
    return !strokes.some((item) => { const tick = item.getBBox(); return tick.height === 0 && tick.width > 0 && tick.width < 100 && Math.abs(tick.y - box.y) <= 1 })
  }, geometry.path)
  expect(intact).toBe(true)
  await canvas.screenshot({ path: `/tmp/viiiz-baseline-${mode}.png` })
  await page.locator('.export-menu > summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG', exact: true }).click()
  const svg = await readFile((await (await download).path())!, 'utf8')
  expect(svg).toContain(`d="${geometry.path}"`)
})
