import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

for (const kind of ['line', 'bar', 'area', 'stream-graph', 'scatter', 'pie', 'waffle', 'treemap', 'map-russia', 'sankey'] as const) {
  test(`${kind} keeps active colors and softly mutes peers without outlines`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
    await page.goto('/editor')
    await page.evaluate(async (kind) => {
      await import('/src/index.css'); await import('/src/App.css')
      const fixture = await import('/src/test-fixtures/chartAudit.browser.tsx')
      fixture.renderConfig(kind, { showValues: false, showLegend: false, showDirectLabels: false })
    }, kind)
    const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    await page.mouse.move(0, 0)
    const original = await canvas.locator('svg').evaluate((svg) => [...svg.querySelectorAll<SVGGeometryElement>('path,rect,circle,polygon')].filter((element) => !element.closest('defs')).map((element) => ({
      key: element.tagName + ['d', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'points', 'transform'].map((key) => element.getAttribute(key)).join('|'),
      fill: element.getAttribute('fill'), stroke: element.getAttribute('stroke'), width: Number(element.getAttribute('stroke-width') ?? 1),
    })))
    const point = await canvas.locator('svg').evaluate((svg, kind) => {
      const ignored = ['none', 'transparent', '#fff', '#ffffff', '#202027', '#000', '#000000', '#d9d7df']
      for (const element of svg.querySelectorAll<SVGGeometryElement>('path,rect,circle,polygon')) {
        if (element.closest('defs') || Number(element.getAttribute('opacity') ?? 1) === 0 || Number(element.getAttribute('fill-opacity') ?? 1) === 0) continue
        if (kind === 'line' || kind === 'area') {
          const color = element.getAttribute('stroke')
          if (element.tagName !== 'path' || !color || ignored.includes(color) || Number(element.getAttribute('stroke-width') ?? 1) < 2 || element.getTotalLength() < 100) continue
          const point = element.getPointAtLength(element.getTotalLength() / 2).matrixTransform(element.getScreenCTM()!)
          return { x: point.x, y: point.y, color }
        }
        const color = element.getAttribute('fill'), bounds = element.getBoundingClientRect()
        if (!color || ignored.includes(color) || bounds.width < 4 || bounds.height < 4) continue
        const inverse = element.getScreenCTM()!.inverse()
        for (let row = 1; row < 5; row++) for (let column = 1; column < 5; column++) {
          const x = bounds.x + bounds.width * column / 5, y = bounds.y + bounds.height * row / 5
          if (element.isPointInFill(new DOMPoint(x, y).matrixTransform(inverse))) return { x, y, color }
        }
      }
      return null
    }, kind)
    expect(point).not.toBeNull()
    await page.mouse.move(point!.x, point!.y)
    await expect.poll(() => canvas.locator('svg').evaluate((svg, original) => [...svg.querySelectorAll('path,rect,circle,polygon')].filter((element) => !element.closest('defs')).some((element) => {
      const key = element.tagName + ['d', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'points', 'transform'].map((key) => element.getAttribute(key)).join('|')
      const before = original.find((item) => item.key === key)
      return before && (before.fill !== element.getAttribute('fill') || before.stroke !== element.getAttribute('stroke'))
    }), original)).toBe(true)
    let activeColor = point!.color
    if (kind === 'map-russia') {
      const region = await page.locator('.chart-tooltip:visible .chart-tooltip-header strong').innerText()
      activeColor = await page.evaluate(async (region) => {
        const { auditFixture } = await import('/src/test-fixtures/chartAudit.ts')
        const { getChartPlugin } = await import('/src/core/chartRegistry.ts')
        const fixture = auditFixture('map-russia'), scene = getChartPlugin('map-russia').compile(fixture.table, fixture.config)
        return scene.plot.regions.find((item: { name: string }) => item.name === region).color
      }, region)
    }
    expect(await canvas.locator('svg').evaluate((svg, color) => [...svg.querySelectorAll('path,rect,circle,polygon')].some((element) => element.getAttribute('fill') === color || element.getAttribute('stroke') === color), activeColor)).toBe(true)
    await page.mouse.move(0, 0)
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    expect(errors).toEqual([])
  })
}

test('hover dims peer value labels and direct labels, then restores them', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css'); await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('line', { title: '', subtitle: '', note: '', source: '', xField: 'x', yField: 'a', yFields: ['a', 'b'], showValues: true, valueLabelMode: 'ends', valueLabelEnds: 'last', showLegend: false, showDirectLabels: true, valueLabelColorBySeries: true, numberDecimals: 0, seriesStyles: { a: { color: '#168a72', legendLabel: 'Альфа' }, b: { color: '#e56b45', legendLabel: 'Бета' } } }, { name: 'values', columns: ['x', 'a', 'b'], rows: [{ x: 'A', a: 10, b: 35 }, { x: 'B', a: 20, b: 45 }, { x: 'C', a: 30, b: 55 }] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const text = (value: string) => canvas.locator('svg text').filter({ hasText: new RegExp(`^${value}$`) }).first()
  const activeValue = text('30'), peerValue = text('55'), activeName = text('Альфа'), peerName = text('Бета')
  for (const element of [activeValue, peerValue, activeName, peerName]) await expect(element).toBeVisible()
  const before = await Promise.all([activeValue, peerValue, activeName, peerName].map((element) => element.getAttribute('fill')))
  const point = await canvas.locator('svg path[stroke="#168a72"]').evaluateAll((paths) => {
    const line = paths.find((path) => (path as SVGPathElement).getTotalLength() > 100) as SVGPathElement
    const pos = line.getPointAtLength(line.getTotalLength() / 2).matrixTransform(line.getScreenCTM()!)
    return { x: pos.x, y: pos.y }
  })
  await page.mouse.move(point.x, point.y)
  await expect.poll(() => peerValue.getAttribute('fill')).not.toBe(before[1])
  await expect.poll(() => peerName.getAttribute('fill')).not.toBe(before[3])
  expect(await activeValue.getAttribute('fill')).toBe(before[0])
  expect(await activeName.getAttribute('fill')).toBe(before[2])
  const downloaded = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/chartAudit.browser.tsx')).exportSvg())
  const svg = await readFile((await (await downloaded).path())!, 'utf8')
  const exported = await page.evaluate((source) => [...new DOMParser().parseFromString(source, 'image/svg+xml').querySelectorAll('text')].filter((element) => ['55', 'Бета'].includes(element.textContent ?? '')).map((element) => ({ text: element.textContent, fill: element.getAttribute('fill') })), svg)
  expect(exported).toEqual(expect.arrayContaining([{ text: '55', fill: before[1] }, { text: 'Бета', fill: before[3] }]))
  await page.mouse.move(0, 0)
  await expect.poll(() => peerValue.getAttribute('fill')).toBe(before[1])
  await expect.poll(() => peerName.getAttribute('fill')).toBe(before[3])
})

test('hover dims values in automatically placed bar labels', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css'); await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('bar', { title: '', subtitle: '', note: '', source: '', xField: 'x', yField: 'a', yFields: ['a', 'b'], showValues: true, showLegend: false, showDirectLabels: false, barValueLabelAbsorption: true, valueLabelAutoContrast: false, seriesStyles: { a: { color: '#168a72' }, b: { color: '#e56b45' } } }, { name: 'values', columns: ['x', 'a', 'b'], rows: [{ x: 'A', a: 12, b: 35 }, { x: 'B', a: 20, b: 45 }] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const text = (value: string) => canvas.locator('svg text').filter({ hasText: new RegExp(`^${value}$`) }).first()
  const active = text('12'), peer = text('35')
  await expect(active).toBeVisible(); await expect(peer).toBeVisible()
  const before = [await active.getAttribute('fill'), await peer.getAttribute('fill')]
  const shape = canvas.locator('svg path[fill="#168a72"], svg rect[fill="#168a72"]').first()
  const bounds = (await shape.boundingBox())!
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await expect.poll(() => peer.getAttribute('fill')).not.toBe(before[1])
  expect(await active.getAttribute('fill')).toBe(before[0])
  await page.mouse.move(0, 0)
  await expect.poll(() => peer.getAttribute('fill')).toBe(before[1])
})

test('endpoint values and direct labels stay still in every hover frame', async ({ page }) => {
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css'); await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('line', { title: '', subtitle: '', note: '', source: '', xField: 'x', yField: 'a', yFields: ['a', 'b'], yAxisMin: 0, yAxisMax: 100, showValues: true, valueLabelMode: 'ends', valueLabelEnds: 'both', showLegend: false, showDirectLabels: true, numberDecimals: 1, numberSuffix: ' ед.', seriesStyles: { a: { color: '#168a72', legendLabel: 'Альфа' }, b: { color: '#e56b45', legendLabel: 'Бета' } } }, { name: 'values', columns: ['x', 'a', 'b'], rows: [{ x: 'A', a: 1.3, b: 40.1 }, { x: 'B', a: 20.2, b: 45.2 }, { x: 'C', a: 30.3, b: 55.3 }] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const names = ['1,3 ед.', '30,3 ед.', '40,1 ед.', '55,3 ед.', 'Альфа', 'Бета']
  const initial = await canvas.locator('svg text').evaluateAll((nodes, names) => nodes.flatMap((node) => names.includes(node.textContent ?? '') ? [{ text: node.textContent, x: node.getBoundingClientRect().x, y: node.getBoundingClientRect().y }] : []), names)
  expect(initial).toHaveLength(names.length)
  const paths = await canvas.locator('svg path').evaluateAll((paths) => paths.flatMap((path) => {
    const color = path.getAttribute('stroke')?.toLowerCase()
    if (!color || !['#168a72', '#e56b45'].includes(color) || (path as SVGPathElement).getTotalLength() < 100) return []
    const point = (path as SVGPathElement).getPointAtLength((path as SVGPathElement).getTotalLength() / 2).matrixTransform((path as SVGPathElement).getScreenCTM()!)
    return [{ x: point.x, y: point.y }]
  }))
  expect(paths).toHaveLength(2)
  const frames = page.evaluate((names) => new Promise<Array<Array<{ text: string | null; x: number; y: number }>>>((resolve) => {
    const result: Array<Array<{ text: string | null; x: number; y: number }>> = []
    const sample = () => {
      result.push([...document.querySelectorAll('#chart-audit-host svg text')].flatMap((node) => names.includes(node.textContent ?? '') ? [{ text: node.textContent, x: node.getBoundingClientRect().x, y: node.getBoundingClientRect().y }] : []))
      if (result.length < 80) requestAnimationFrame(sample); else resolve(result)
    }
    requestAnimationFrame(sample)
  }), names)
  await page.mouse.move(paths[0].x, paths[0].y, { steps: 4 })
  await page.mouse.move(paths[1].x, paths[1].y, { steps: 4 })
  await page.mouse.move(0, 0)
  for (const frame of await frames) for (const expected of initial) {
    const actual = frame.find((item) => item.text === expected.text)
    expect(actual).toBeDefined()
    expect(Math.abs(actual!.x - expected.x), `${expected.text}: ${JSON.stringify({actual, expected})}`).toBeLessThan(1)
    expect(Math.abs(actual!.y - expected.y), `${expected.text}: ${JSON.stringify({actual, expected})}`).toBeLessThan(1)
  }
})

test('direct labels appear in their final positions when enabled', async ({ page }) => {
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css'); await import('/src/App.css')
    const fixture = await import('/src/test-fixtures/chartAudit.browser.tsx')
    fixture.renderInteractive('line', { showDirectLabels: false, showLegend: false, showValues: true, valueLabelMode: 'ends', valueLabelEnds: 'both', seriesStyles: { Значение: { legendLabel: 'Первый ряд' }, Другой: { legendLabel: 'Второй ряд' } } }, true)
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const frames = await page.evaluate(async () => {
    const fixture = await import('/src/test-fixtures/chartAudit.browser.tsx')
    const result: Array<Array<{ text: string; x: number; y: number }>> = []
    const done = new Promise<void>((resolve) => {
      const sample = () => {
        result.push([...document.querySelectorAll('#chart-audit-host svg text')].flatMap((node) => {
          const text = node.textContent ?? ''
          if (!['Первый ряд', 'Второй ряд'].includes(text)) return []
          const rect = node.getBoundingClientRect()
          return [{ text, x: rect.x, y: rect.y }]
        }))
        if (result.length < 60) requestAnimationFrame(sample); else resolve()
      }
      requestAnimationFrame(sample)
    })
    fixture.patchConfig({ showDirectLabels: true })
    await done
    return result
  })
  const visible = frames.filter((frame) => frame.length > 0)
  expect(visible.length).toBeGreaterThan(10)
  const final = visible.at(-1)!
  expect(final).toHaveLength(2)
  for (const frame of visible) for (const actual of frame) {
    const expected = final.find((item) => item.text === actual.text)
    expect(expected).toBeDefined()
    expect(Math.abs(actual.x - expected!.x), JSON.stringify({actual, expected, final})).toBeLessThan(1)
    expect(Math.abs(actual.y - expected!.y)).toBeLessThan(1)
  }
})
