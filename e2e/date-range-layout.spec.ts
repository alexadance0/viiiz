import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('spline clipping survives editor refresh and SVG export', async ({ page }) => {
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('spline', { xField: 'date', yField: 'value', yFields: ['value'], aggregation: 'none', xAxisMin: '2020-01-01', xAxisMax: '2024-01-01', showValues: false, showLegend: false, showDirectLabels: false, dateLabelFormat: 'year-full', dateAxisStepUnit: 'year', xAxisStep: 1, seriesStyles: { value: { color: '#1677a6' } } }, {
      name: 'Range', columns: ['date', 'value'], rows: [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map((year, index) => ({ date: new Date(year, 0, 1), value: [2, 4, 2, 8, 3, 7, 4, 5, 3][index] })),
    })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const check = (svg: SVGElement) => {
    const tick = (year: string) => [...svg.querySelectorAll('text')].find((node) => node.textContent === year)!
    const line = [...svg.querySelectorAll('path')].find((node) => node.getAttribute('stroke') === '#1677a6')!
    const clipGroup = line.closest('[clip-path]')!
    const id = clipGroup.getAttribute('clip-path')!.match(/#([^\)]+)/)![1]
    const clip = svg.querySelector<SVGGraphicsElement>(`#${id} path, #${id} rect`)!
    const rect = clip.getBBox(), transform = svg.getScreenCTM()!, left = tick('2020').getBoundingClientRect(), right = tick('2024').getBoundingClientRect()
    return { left: rect.x * transform.a + transform.e, right: (rect.x + rect.width) * transform.a + transform.e, start: left.x + left.width / 2, end: right.x + right.width / 2 }
  }
  const bounds = await canvas.locator('svg').evaluate(check)
  expect(bounds.left).toBeCloseTo(bounds.start, 0)
  expect(bounds.right).toBeCloseTo(bounds.end, 0)
  const line = canvas.locator('svg path[stroke="#1677a6"]').first()
  const point = await line.evaluate((path: SVGPathElement) => {
    const local = path.getPointAtLength(path.getTotalLength() / 2), transform = path.getScreenCTM()!
    return { x: local.x * transform.a + local.y * transform.c + transform.e, y: local.x * transform.b + local.y * transform.d + transform.f }
  })
  await page.evaluate(() => {
    const state = window as typeof window & { clipFrames?: number[] }
    state.clipFrames = []
    const until = performance.now() + 1400
    const sample = () => {
      const svg = document.querySelector<SVGSVGElement>('#chart-audit-host svg')
      const line = svg?.querySelector('path[stroke="#1677a6"]')
      const id = line?.closest('[clip-path]')?.getAttribute('clip-path')?.match(/#([^\)]+)/)?.[1]
      const clip = id && svg?.querySelector<SVGGraphicsElement>(`#${id} path, #${id} rect`)
      const tick = svg && [...svg.querySelectorAll('text')].find((node) => node.textContent === '2020')
      const lastTick = svg && [...svg.querySelectorAll('text')].find((node) => node.textContent === '2024')
      if (clip && svg && tick && lastTick) {
        const rect = clip.getBBox(), matrix = svg.getScreenCTM()!, label = tick.getBoundingClientRect(), last = lastTick.getBoundingClientRect()
        state.clipFrames!.push(Math.max(Math.abs(rect.x * matrix.a + matrix.e - label.x - label.width / 2), Math.abs((rect.x + rect.width) * matrix.a + matrix.e - last.x - last.width / 2)))
      }
      if (performance.now() < until) requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.mouse.move(point.x, point.y)
  await expect.poll(async () => {
    const current = await canvas.locator('svg').evaluate(check)
    return Math.abs(current.left - current.start) + Math.abs(current.right - current.end)
  }).toBeLessThan(2)
  await page.waitForTimeout(1500)
  const frames = await page.evaluate(() => (window as typeof window & { clipFrames: number[] }).clipFrames)
  expect(frames.length).toBeGreaterThan(10)
  expect(Math.max(...frames)).toBeLessThan(2)
  const download = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  const svg = await readFile((await (await download).path())!, 'utf8')
  const exportClip = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
    const line = [...doc.querySelectorAll('path')].find((path) => path.getAttribute('stroke') === '#1677a6')!
    const id = line.closest('[clip-path]')!.getAttribute('clip-path')!.match(/#([^\)]+)/)![1]
    return doc.querySelector(`#${id} path, #${id} rect`)?.getAttribute('d')
  }, svg)
  const previewClip = await canvas.locator('svg').evaluate((root) => {
    const line = root.querySelector('path[stroke="#1677a6"]')!
    const id = line.closest('[clip-path]')!.getAttribute('clip-path')!.match(/#([^\)]+)/)![1]
    return root.querySelector(`#${id} path, #${id} rect`)?.getAttribute('d')
  })
  expect(exportClip).toBeTruthy()
  expect(exportClip).toBe(previewClip)
})

test('stream bands and their automatic scale follow the selected dates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('stream-graph', { xField: 'date', yField: 'a', yFields: ['a', 'b'], aggregation: 'none', xAxisMin: '2021-01-01', xAxisMax: '2022-01-01', showValues: false, showLegend: false, showDirectLabels: false, dateLabelFormat: 'year-full', dateAxisStepUnit: 'year', xAxisStep: 1, seriesStyles: { a: { color: '#1677a6' }, b: { color: '#36a476' } } }, {
      name: 'Stream range', columns: ['date', 'a', 'b'], rows: [1000, 10, 20, 2000].map((value, index) => ({ date: new Date(2020 + index, 0, 1), a: value, b: value })),
    })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(page.locator('.chart-render-error')).toHaveCount(0)
  const result = await canvas.locator('svg').evaluate((svg: SVGSVGElement) => {
    const band = [...svg.querySelectorAll('path')].find((path) => path.getAttribute('fill') === '#1677a6')!
    const clipId = band.closest('[clip-path]')?.getAttribute('clip-path')?.match(/#([^\)]+)/)?.[1]
    const shape = clipId && svg.querySelector<SVGGraphicsElement>(`#${clipId} path, #${clipId} rect`)
    const tick = (year: string) => [...svg.querySelectorAll('text')].find((node) => node.textContent === year)!.getBoundingClientRect()
    const start = tick('2021'), end = tick('2022'), matrix = svg.getScreenCTM()!, rect = shape!.getBBox()
    const values = [...svg.querySelectorAll('text')].map((node) => Number(node.textContent)).filter((number) => Number.isFinite(number) && Math.abs(number) < 1000)
    return { left: rect.x * matrix.a + matrix.e, right: (rect.x + rect.width) * matrix.a + matrix.e, start: start.x + start.width / 2, end: end.x + end.width / 2, values }
  })
  expect(result.left).toBeCloseTo(result.start, 0)
  expect(result.right).toBeCloseTo(result.end, 0)
  expect(Math.max(...result.values)).toBeLessThan(100)
  const download = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  const svg = await readFile((await (await download).path())!, 'utf8')
  const exportedClip = await page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
    const band = [...doc.querySelectorAll('path')].find((path) => path.getAttribute('fill') === '#1677a6')!
    const id = band.closest('[clip-path]')!.getAttribute('clip-path')!.match(/#([^\)]+)/)![1]
    return doc.querySelector(`#${id} path, #${id} rect`)?.getAttribute('d')
  }, svg)
  const previewClip = await canvas.locator('svg').evaluate((root) => {
    const band = root.querySelector('path[fill="#1677a6"]')!
    const id = band.closest('[clip-path]')!.getAttribute('clip-path')!.match(/#([^\)]+)/)![1]
    return root.querySelector(`#${id} path, #${id} rect`)?.getAttribute('d')
  })
  expect(exportedClip).toBeTruthy()
  expect(exportedClip).toBe(previewClip)
})

test('dual-axis lines cross date boundaries even when no observation lies inside', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('dual-axis', { xField: 'date', yField: 'a', yFields: ['a', 'b'], aggregation: 'none', xAxisMin: '2021-04-01', xAxisMax: '2021-10-01', missingMode: 'connect', showValues: false, showLegend: false, showDirectLabels: false, seriesStyles: { a: { color: '#36a476', dualAxisSide: 'left' }, b: { color: '#1677a6', dualAxisSide: 'right' } } }, {
      name: 'Dual range', columns: ['date', 'a', 'b'], rows: [1000, 10, 20, 2000].map((value, index) => ({ date: new Date(2020 + index, 0, 1), a: value, b: value })),
    })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(page.locator('.chart-render-error')).toHaveCount(0)
  const path = canvas.locator('svg path[stroke="#1677a6"]').first()
  await expect(path).toBeVisible()
  expect((await path.boundingBox())!.width).toBeGreaterThan(100)
  const download = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  expect(await readFile((await (await download).path())!, 'utf8')).toContain('#1677a6')
})

test('bump chart scales ranks to its selected dates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('bump', { xField: 'date', yField: 'a', yFields: ['a', 'b', 'c'], aggregation: 'none', bumpMode: 'rank', xAxisMin: '2021-01-01', xAxisMax: '2022-01-01', showValues: false, showLegend: false, showDirectLabels: false }, {
      name: 'Rank range', columns: ['date', 'a', 'b', 'c'], rows: [
        { date: new Date(2020, 0, 1), a: 1, b: 2, c: 20 }, { date: new Date(2021, 0, 1), a: 1, b: 2, c: null },
        { date: new Date(2022, 0, 1), a: 2, b: 1, c: null }, { date: new Date(2023, 0, 1), a: 1, b: 2, c: 30 },
      ],
    })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(page.locator('.chart-render-error')).toHaveCount(0)
  const labels = await canvas.locator('svg text').allTextContents()
  expect(labels).toContain('1')
  expect(labels).toContain('2')
  expect(labels).not.toContain('20')
  expect(labels).not.toContain('30')
})
