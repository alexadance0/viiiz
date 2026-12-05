import { test, expect } from '@playwright/test'

test.describe.configure({ mode: 'parallel' })

for (let batch = 0; batch < 4; batch++) test(`stable plot and exports across chart orientations, batch ${batch + 1}`, async ({ page }, info) => {
  test.setTimeout(240_000)
  await page.setViewportSize({ width: 1500, height: 1050 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(() => {
    const files: Array<Promise<{ name: string; text?: string; signature?: number[]; width?: number; height?: number }>> = []
    Object.assign(window, { exportedChartFiles: files })
    const click = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download || !this.href.startsWith('blob:')) return click.call(this)
      const name = this.download
      files.push(fetch(this.href).then(async (response) => {
        if (name.endsWith('.svg')) return { name, text: await response.text() }
        const bytes = new Uint8Array(await response.arrayBuffer()), view = new DataView(bytes.buffer)
        return { name, signature: [...bytes.slice(0, 8)], width: view.getUint32(16), height: view.getUint32(20) }
      }))
    }
  })
  const cases = await page.evaluate(async () => {
    await import('/src/index.css'); await import('/src/App.css'); await import('/src/test-fixtures/chartAudit.browser.tsx')
    const { chartRegistry } = await import('/src/core/chartRegistry.ts')
    return chartRegistry.filter((plugin) => plugin.capabilities.coordinateSystem === 'cartesian').flatMap((plugin) => (plugin.capabilities.orientation ?? ['vertical']).map((orientation) => ({ kind: plugin.id, orientation })))
  })
  const covered = []
  for (const [index, scenario] of cases.entries()) {
    if (index % 4 !== batch) continue
    let grid: number[] | undefined
    for (const mode of ['off', 'auto', 'top', 'bottom'] as const) {
      await test.step(`${scenario.kind} / ${scenario.orientation} / ${mode}`, async () => {
        await page.evaluate(async ({ scenario, mode }) => {
          const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
          const visible = mode !== 'off'
          renderConfig(scenario.kind, { canvasWidth: 1200, canvasHeight: 800, barOrientation: scenario.orientation, dumbbellOrientation: scenario.orientation, distributionOrientation: scenario.orientation, showValues: visible, scatterShowLabels: visible, distributionShowLabels: visible, slopeShowValues: visible, distributionHistogramLabels: visible ? 'count' : 'none', valueLabelPosition: mode === 'off' ? 'auto' : mode, scatterLabelPosition: mode === 'bottom' ? 'bottom' : 'top', distributionLabelPosition: mode === 'bottom' ? 'bottom' : 'top', showXAxisLine: true, showYAxisLine: true, showHorizontalGrid: true, showVerticalGrid: true, axisLineColor: '#202027', gridColor: '#d9d7df', valueAxisLabelPlacement: 'outside' })
        }, { scenario, mode })
        const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
        await expect(canvas).toHaveAttribute('data-render-status', 'settled')
        const shapes = await canvas.locator('.chart-canvas svg').evaluate((svg) => {
          const paths = (color: string) => [...svg.querySelectorAll('path')].filter((path) => path.getAttribute('stroke') === color && path.getAttribute('stroke-opacity') !== '0' && path.getAttribute('opacity') !== '0').map((path) => [path.getAttribute('d'), path.getAttribute('transform')].join('|')).sort()
          const rectangles = [...svg.querySelectorAll<SVGPathElement>('path')].filter((path) => path.getAttribute('stroke') === '#d9d7df').map((path) => path.getBBox()); return { axes: paths('#202027'), grid: paths('#d9d7df'), bounds: [Math.min(...rectangles.map((r) => r.x)), Math.min(...rectangles.map((r) => r.y)), Math.max(...rectangles.map((r) => r.x + r.width)), Math.max(...rectangles.map((r) => r.y + r.height))] }
        })
        if (!grid) grid = shapes.bounds
        else expect(shapes.bounds, `${scenario.kind}: grid frame moved in ${mode}`).toEqual(grid)
        console.info(`${scenario.kind}/${scenario.orientation}/${mode}: SVG`)
        await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
        const svg = await page.evaluate(async () => (await (window as unknown as { exportedChartFiles: Array<Promise<{ text: string }>> }).exportedChartFiles.at(-1)!).text)
        expect(svg).not.toMatch(/NaN|Infinity/)
        const exported = await page.evaluate((svg) => {
          const root = new DOMParser().parseFromString(svg, 'image/svg+xml')
          const paths = (color: string) => [...root.querySelectorAll('path')].filter((path) => path.getAttribute('stroke') === color && path.getAttribute('stroke-opacity') !== '0' && path.getAttribute('opacity') !== '0').map((path) => [path.getAttribute('d'), path.getAttribute('transform')].join('|')).sort()
          return { axes: paths('#202027'), grid: paths('#d9d7df') }
        }, svg)
        expect(exported.axes, `${scenario.kind}: exported axes differ`).toEqual(shapes.axes)
        expect(exported.grid, `${scenario.kind}: exported grid differs`).toEqual(shapes.grid)
        if (mode === 'auto') {
          console.info(`${scenario.kind}/${scenario.orientation}: PNG`)
          await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportPng())
          const png = await page.evaluate(async () => await (window as unknown as { exportedChartFiles: Array<Promise<{ signature: number[]; width: number; height: number }>> }).exportedChartFiles.at(-1)!)
          expect(png.signature).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
          expect([png.width, png.height]).toEqual([1200, 800])
          if (['line', 'horizontal-bar', 'waterfall', 'butterfly', 'slope', 'scatter', 'violinplot', 'histogram'].includes(scenario.kind)) await canvas.screenshot({ path: info.outputPath(`${scenario.kind}-${scenario.orientation}.png`) })
        }
      })
    }
    covered.push(scenario)
  }
  await info.attach('coverage', { body: JSON.stringify(covered, null, 2), contentType: 'application/json' })
})
