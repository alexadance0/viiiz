import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('endpoint values align with their direct series labels', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css'); await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('line', { title: '', subtitle: '', source: '', note: '', xField: 'x', yField: 'a', yFields: ['a', 'b'], showValues: true, valueLabelMode: 'ends', valueLabelEnds: 'last', valueLabelPosition: 'right', showLegend: false, showDirectLabels: true, directLabelWrap: false, seriesStyles: { a: { legendLabel: 'Первый' }, b: { legendLabel: 'Второй' } } }, { name: 'values', columns: ['x', 'a', 'b'], rows: [{ x: '2025', a: 10, b: 12 }, { x: '2026', a: 21, b: 22 }] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  for (const [value, name] of [['21', 'Первый'], ['22', 'Второй']]) {
    const number = await canvas.locator('svg text').filter({ hasText: new RegExp(`^${value}$`) }).last().boundingBox()
    const label = await canvas.locator('svg text').filter({ hasText: new RegExp(`^${name}$`) }).boundingBox()
    expect(number).not.toBeNull()
    expect(label).not.toBeNull()
    expect(Math.abs(number!.y + number!.height / 2 - label!.y - label!.height / 2)).toBeLessThan(1)
  }
})

for (const kind of ['stream-graph', 'line', 'bar', 'horizontal-bar', 'stacked-area', 'bump', 'moving-average-line'] as const) {
  test(`${kind} wraps series names, pins their position and exports it`, async ({ page }) => {
    if (kind !== 'line') await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
    await page.goto('/editor')
    await page.evaluate(async (kind) => {
      await import('/src/index.css'); await import('/src/App.css')
      const fixture = await import('/src/test-fixtures/directLabels.browser.tsx')
      fixture.render(kind)
    }, kind)
    const canvas = page.locator('#direct-label-test-host .chart-canvas-shell')
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    await page.getByRole('button', { name: 'Расположение подписей', exact: true }).click()
    const handle = page.getByRole('button', { name: 'Переместить подпись Выручка от цифровой музыки', exact: true }).first()
    await expect(handle).toBeVisible()
    const before = (await handle.boundingBox())!
    const sameName = page.getByRole('button', { name: 'Переместить подпись Выручка от цифровой музыки', exact: true })
    const otherBefore = await sameName.count() > 1 ? await sameName.nth(1).boundingBox() : null
    const labelColor = await canvas.locator('svg text').filter({ hasText: /^Выручка от$/ }).first().getAttribute('fill')
    const leaders = canvas.locator(`svg [stroke="${labelColor}"][fill="none"]`)
    const leaderBefore = kind === 'bar' || kind === 'horizontal-bar' ? await leaders.evaluateAll((nodes) => nodes.map((node) => ['d', 'points', 'x1', 'y1', 'x2', 'y2'].map((key) => node.getAttribute(key)))) : []
    expect(before.height).toBeGreaterThan(30)
    const automaticRevision = (await canvas.getAttribute('data-render-revision'))!
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
    await page.mouse.down()
    await page.mouse.move(before.x + before.width / 2 - 35, before.y + before.height / 2 + 45, { steps: 6 })
    await page.mouse.up()
    await expect(canvas).not.toHaveAttribute('data-render-revision', automaticRevision)
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    await expect(page.locator('.direct-label-toolbar')).toContainText('Закреплено')
    const after = (await handle.boundingBox())!
    expect(after.y + after.height / 2 - before.y - before.height / 2).toBeCloseTo(45, 0)
    if (leaderBefore.length) {
      expect(await leaders.evaluateAll((nodes) => nodes.map((node) => ['d', 'points', 'x1', 'y1', 'x2', 'y2'].map((key) => node.getAttribute(key))))).not.toEqual(leaderBefore)
      const paths = await leaders.evaluateAll((nodes) => nodes.filter((node) => node.getAttribute('stroke-linecap') === 'round').map((node) => node.getAttribute('d')))
      expect(paths).toEqual(expect.arrayContaining([expect.stringMatching(/^M[^LC]+L[^LC]+L[^LC]+L[^LC]+$/)]))
    }
    if (otherBefore) {
      const otherAfter = (await sameName.nth(1).boundingBox())!
      expect(otherAfter.y).toBeCloseTo(otherBefore.y, 0)
      expect(otherAfter.x).toBeCloseTo(otherBefore.x, 0)
    }
    const id = (await handle.getAttribute('data-label-id'))!
    const position = await page.evaluate(async (id) => (await import('/src/test-fixtures/directLabels.browser.tsx')).configuration().directLabelPositions![id], id)
    expect(position.y).toBeGreaterThan(0)
    const nameLines = ['Выручка от', 'цифровой музыки']
    const displayed = await canvas.locator('svg text').evaluateAll((nodes, nameLines) => nodes.filter((node) => nameLines.includes(node.textContent ?? '')).map((node) => { const point = new DOMPoint(Number(node.getAttribute('x')), Number(node.getAttribute('y'))).matrixTransform((node as SVGGraphicsElement).getCTM() ?? new DOMMatrix()); return { text: node.textContent, x: point.x, y: point.y } }), nameLines)
    const download = page.waitForEvent('download')
    await page.evaluate(async () => (await import('/src/test-fixtures/directLabels.browser.tsx')).exportSvg())
    const svg = await readFile((await (await download).path())!, 'utf8')
    expect(svg).toContain('цифровой музыки')
    expect(svg).not.toContain('direct-label-handle')
    const exported = await page.evaluate(({ svg, nameLines }) => {
      const root = document.importNode(new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement, true) as unknown as SVGSVGElement
      root.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden'
      document.body.append(root)
      const labels = [...root.querySelectorAll('text')].filter((node) => nameLines.includes(node.textContent ?? '')).map((node) => { const point = new DOMPoint(Number(node.getAttribute('x')), Number(node.getAttribute('y'))).matrixTransform(node.getCTM() ?? new DOMMatrix()); return { text: node.textContent, x: point.x, y: point.y } })
      root.remove()
      return labels
    }, { svg, nameLines })
    displayed.sort((a, b) => String(a.text).localeCompare(String(b.text)) || a.x - b.x || a.y - b.y)
    exported.sort((a, b) => String(a.text).localeCompare(String(b.text)) || a.x - b.x || a.y - b.y)
    expect(exported.length).toBe(displayed.length)
    expect(exported.length).toBeGreaterThanOrEqual(2)
    for (const [index, label] of exported.entries()) {
      expect(label.text).toBe(displayed[index].text)
      expect(label.x).toBeCloseTo(displayed[index].x, 2)
      expect(label.y).toBeCloseTo(displayed[index].y, 2)
    }
    const pinnedRevision = (await canvas.getAttribute('data-render-revision'))!
    await page.getByRole('button', { name: 'Вернуть все подписи автоматически', exact: true }).click()
    await expect(canvas).not.toHaveAttribute('data-render-revision', pinnedRevision)
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    const restored = (await handle.boundingBox())!
    expect(restored.y).toBeCloseTo(before.y, 0)
    expect(restored.x).toBeCloseTo(before.x, 0)
    if (leaderBefore.length) expect(await leaders.evaluateAll((nodes) => nodes.map((node) => ['d', 'points', 'x1', 'y1', 'x2', 'y2'].map((key) => node.getAttribute(key))))).toEqual(leaderBefore)
    expect(errors).toEqual([])
  })
}

test('editor keeps series placement controls in the direct legend settings and supports undo', async ({ page }) => {
  await page.goto('/editor')
  await page.getByRole('button', { name: 'Музыка в США · 1973–2025', exact: true }).click()
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  const canvas = page.locator('.chart-canvas-shell[data-chart-kind="stream-graph"]')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const menu = page.locator('.canvas-floating-menu')
  await expect(menu.getByRole('button', { name: 'Расположение подписей', exact: true })).toHaveCount(0)
  const legend = page.locator('details.legend-settings')
  await legend.locator(':scope > summary').click()
  await legend.getByRole('button', { name: 'Расположение подписей', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Переносить длинные названия на две строки', exact: true })).toBeChecked()
  const handle = page.getByRole('button', { name: 'Переместить подпись CD', exact: true })
  const before = (await handle.boundingBox())!
  const revision = (await canvas.getAttribute('data-render-revision'))!
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
  await page.mouse.down()
  await page.mouse.move(before.x + before.width / 2 + 20, before.y + before.height / 2 + 25, { steps: 5 })
  await page.mouse.up()
  await expect(canvas).not.toHaveAttribute('data-render-revision', revision)
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(page.locator('.direct-label-toolbar')).toContainText('Закреплено')
  const pinnedRevision = (await canvas.getAttribute('data-render-revision'))!
  await menu.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect(canvas).not.toHaveAttribute('data-render-revision', pinnedRevision)
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(page.locator('.direct-label-toolbar')).toContainText('Автоматически')
  const restored = (await handle.boundingBox())!
  expect(restored.x).toBeCloseTo(before.x, 0)
  expect(restored.y).toBeCloseTo(before.y, 0)
})

test('return to automatic restores every moved label and leaving legend settings exits placement mode', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  await page.getByRole('button', { name: 'Музыка в США · 1973–2025', exact: true }).click()
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  const canvas = page.locator('.chart-canvas-shell[data-chart-kind="stream-graph"]')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const legend = page.locator('details.legend-settings')
  await legend.locator(':scope > summary').click()
  await legend.getByRole('button', { name: 'Расположение подписей', exact: true }).click()
  const originals: Array<{ name: string; x: number; y: number }> = []
  for (const name of ['CD', 'Винил']) {
    const handle = page.getByRole('button', { name: `Переместить подпись ${name}`, exact: true })
    const box = (await handle.boundingBox())!
    originals.push({ name, x: box.x + box.width / 2, y: box.y + box.height / 2 })
    const revision = (await canvas.getAttribute('data-render-revision'))!
    await handle.press('Shift+ArrowDown')
    await expect(canvas).not.toHaveAttribute('data-render-revision', revision)
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    const moved = (await handle.boundingBox())!
    expect(moved.y + moved.height / 2).toBeGreaterThan(box.y + box.height / 2 + 1)
  }
  const reset = legend.getByRole('button', { name: 'Вернуть все подписи автоматически', exact: true })
  await expect(reset).toBeEnabled()
  const revision = (await canvas.getAttribute('data-render-revision'))!
  await reset.click()
  await expect(canvas).not.toHaveAttribute('data-render-revision', revision)
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(reset).toBeDisabled()
  for (const original of originals) {
    const restored = (await page.getByRole('button', { name: `Переместить подпись ${original.name}`, exact: true }).boundingBox())!
    expect(restored.x + restored.width / 2).toBeCloseTo(original.x, 0)
    expect(restored.y + restored.height / 2).toBeCloseTo(original.y, 0)
  }
  await legend.locator(':scope > summary').click()
  await expect(page.locator('.direct-label-handles')).toHaveCount(0)
  await legend.locator(':scope > summary').click()
  await expect(legend.getByRole('button', { name: 'Расположение подписей', exact: true })).toHaveAttribute('aria-pressed', 'false')
})

test('a pinned stacked-bar label stays in place in every frame while hovering rows', async ({ page }) => {
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css')
    await import('/src/App.css')
    const { render } = await import('/src/test-fixtures/directLabels.browser.tsx')
    render('normalized-stacked-bar')
  })
  const canvas = page.locator('#direct-label-test-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await page.getByRole('button', { name: 'Расположение подписей', exact: true }).click()
  const handle = page.getByRole('button', { name: 'Переместить подпись Выручка от цифровой музыки', exact: true })
  await expect(handle).toBeVisible()
  const handleBox = (await handle.boundingBox())!
  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(handleBox.x + handleBox.width / 2 - 90, handleBox.y + handleBox.height / 2 + 65, { steps: 8 })
  await page.mouse.up()
  await expect(page.locator('.direct-label-toolbar')).toContainText('Закреплено')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await page.getByRole('button', { name: 'Готово', exact: true }).click()

  const text = canvas.locator('svg text').filter({ hasText: /^Выручка от$/ })
  const pinned = (await text.boundingBox())!
  const anchors = await canvas.locator('svg').evaluate((svg) => Array.from(svg.querySelectorAll('path')).flatMap((path) => {
    const bounds = path.getBoundingClientRect(), fill = path.getAttribute('fill')
    return fill && fill !== 'none' && bounds.width > 12 && bounds.width < 180 && bounds.height > 20
      ? [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2, fill }] : []
  }))
  const first = anchors[0], second = anchors.find(({ fill }) => fill !== first?.fill)
  expect(first).toBeDefined()
  expect(second).toBeDefined()
  const revision = await canvas.getAttribute('data-render-revision')
  const frames = page.evaluate(() => new Promise<Array<{ x: number; y: number } | null>>((resolve) => {
    const positions: Array<{ x: number; y: number } | null> = []
    const sample = () => {
      const node = [...document.querySelectorAll('#direct-label-test-host svg text')].find((text) => text.textContent === 'Выручка от')
      const bounds = node?.getBoundingClientRect()
      positions.push(bounds ? { x: bounds.x, y: bounds.y } : null)
      if (positions.length < 30) requestAnimationFrame(sample)
      else resolve(positions)
    }
    requestAnimationFrame(sample)
  }))
  await page.mouse.move(first.x, first.y, { steps: 6 })
  await page.mouse.move(second!.x, second!.y, { steps: 8 })
  await page.mouse.move(4, 4, { steps: 7 })
  await expect(canvas).not.toHaveAttribute('data-render-revision', revision!)
  for (const position of await frames) {
    expect(position).not.toBeNull()
    expect(Math.abs(position!.x - pinned.x)).toBeLessThan(1)
    expect(Math.abs(position!.y - pinned.y)).toBeLessThan(1)
  }
})

test('stacked bar automatically separates adjacent wrapped series labels', async ({ page }) => {
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => {
    await import('/src/index.css'); await import('/src/App.css')
    const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
    renderConfig('stacked-bar', { title: '', subtitle: '', source: '', note: '', xField: 'x', yField: 'a', yFields: ['a', 'b', 'c'], showValues: false, showLegend: false, showDirectLabels: true, directLabelMaxWidth: 130, seriesStyles: { a: { legendLabel: 'Банки' }, b: { legendLabel: 'Нефинансовые корпорации' }, c: { legendLabel: 'Прочие и нераспределенные' } } }, { name: 'values', columns: ['x', 'a', 'b', 'c'], rows: [{ x: '2025', a: 8, b: .5, c: .5 }, { x: '2026', a: 8, b: .5, c: .5 }] })
  })
  const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const boxes = await canvas.locator('svg text').evaluateAll((nodes) => nodes.filter((node) => ['Нефинансовые', 'корпорации', 'Прочие и', 'нераспределенные'].includes(node.textContent ?? '')).map((node) => { const r = node.getBoundingClientRect(); return { text: node.textContent, x: r.x, y: r.y, right: r.right, bottom: r.bottom } }))
  expect(boxes).toHaveLength(4)
  const a = boxes.filter((box) => ['Нефинансовые', 'корпорации'].includes(box.text!))
  const b = boxes.filter((box) => ['Прочие и', 'нераспределенные'].includes(box.text!))
  expect(Math.max(...b.map((box) => box.bottom))).toBeLessThan(Math.min(...a.map((box) => box.y)))
})

for (const [kind, patch] of [
  ['line', {}], ['line', { yAxisPosition: 'right' }], ['line', { showDirectLabelLines: true }], ['line', { showValues: true, valueLabelMode: 'ends', valueLabelEnds: 'both' }], ['spline', {}], ['step-line', {}], ['indexed-line', {}], ['seasonal-line', { seasonalAccentYears: ['2025'] }],
  ['bump', { bumpShowStartLabels: true }], ['bump', { bumpShowStartLabels: true, yAxisPosition: 'right', showDirectLabelLines: true }], ['area', {}], ['stacked-area', {}], ['normalized-stacked-area', {}], ['stream-graph', {}],
  ['stacked-bar', {}], ['stacked-bar', { yAxisPosition: 'right' }], ['stacked-bar', { showValues: true, valueLabelPosition: 'inside-center' }], ['normalized-stacked-bar', {}], ['horizontal-stacked-bar', {}], ['horizontal-normalized-stacked-bar', {}],
  ['lollipop', {}], ['horizontal-lollipop', {}], ['dumbbell', {}], ['dumbbell', { dumbbellOrientation: 'vertical' }], ['dot-plot', {}], ['dot-plot', { dumbbellOrientation: 'vertical' }],
  ['marimekko', {}], ['marimekko', { barOrientation: 'horizontal' }], ['marimekko-absolute', {}], ['marimekko-absolute', { barOrientation: 'horizontal' }], ['butterfly', {}], ['butterfly', { butterflyCategoryPosition: 'left' }], ['butterfly', { butterflyCategoryPosition: 'right' }],
  ['moving-average-line', {}], ['moving-average-scatter', {}], ['range-line', {}], ['step-range-line', {}], ['confidence-line', {}],
] as const) test(`manual labels and reset: ${kind} ${JSON.stringify(patch)}`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async ({ kind, patch }) => {
    await import('/src/index.css'); await import('/src/App.css')
    const fixture = await import('/src/test-fixtures/directLabels.browser.tsx')
    fixture.render(kind, patch)
  }, { kind, patch })
  const canvas = page.locator('#direct-label-test-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await page.getByRole('button', { name: 'Расположение подписей', exact: true }).click()
  const handles = canvas.locator('.direct-label-handle')
  expect(await handles.count()).toBeGreaterThan(0)
  const before = await handles.evaluateAll((nodes) => nodes.map((node) => { const r = node.getBoundingClientRect(); return { id: node.getAttribute('data-label-id'), x: r.x + r.width / 2, y: r.y + r.height / 2 } }))
  const initialLeaders = await canvas.locator('svg path[fill="none"][stroke-linejoin="round"]').evaluateAll((nodes) => nodes.map((node) => `${node.getAttribute('stroke')}:${node.getAttribute('d')}`).sort())
  const first = handles.first(), revision = await canvas.getAttribute('data-render-revision')
  await first.press('Shift+ArrowDown')
  await expect(canvas).not.toHaveAttribute('data-render-revision', revision!)
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  if (before.length > 1) {
    const revision = await canvas.getAttribute('data-render-revision')
    await handles.nth(1).press('Shift+ArrowUp')
    await expect(canvas).not.toHaveAttribute('data-render-revision', revision!)
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  }
  const reset = page.getByRole('button', { name: 'Вернуть все подписи автоматически', exact: true })
  await expect(reset).toBeEnabled()
  const movedRevision = await canvas.getAttribute('data-render-revision')
  await reset.click()
  await expect(canvas).not.toHaveAttribute('data-render-revision', movedRevision!)
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(reset).toBeDisabled()
  const after = await handles.evaluateAll((nodes) => nodes.map((node) => { const r = node.getBoundingClientRect(); return { id: node.getAttribute('data-label-id'), x: r.x + r.width / 2, y: r.y + r.height / 2 } }))
  expect(after.length).toBe(before.length)
  const restoredLeaders = await canvas.locator('svg path[fill="none"][stroke-linejoin="round"]').evaluateAll((nodes) => nodes.map((node) => `${node.getAttribute('stroke')}:${node.getAttribute('d')}`).sort())
  expect(restoredLeaders).toEqual(initialLeaders)
  for (const original of before) {
    const restored = after.find((item) => item.id === original.id)
    expect(restored, String(original.id)).toBeDefined()
    expect(Math.abs(restored!.x - original.x), String(original.id)).toBeLessThan(1)
    expect(Math.abs(restored!.y - original.y), String(original.id)).toBeLessThan(1)
  }
})

for (const [kind, patch] of [
  ['line', {}], ['line', { yAxisPosition: 'right' }], ['spline', {}], ['step-line', {}], ['indexed-line', {}], ['seasonal-line', { seasonalAccentYears: ['2025'] }],
  ['bump', { bumpShowStartLabels: true }], ['area', {}], ['stacked-area', {}], ['normalized-stacked-area', {}], ['stream-graph', {}],
  ['stacked-bar', {}], ['stacked-bar', { yAxisPosition: 'right' }], ['normalized-stacked-bar', {}], ['horizontal-stacked-bar', {}], ['horizontal-normalized-stacked-bar', {}],
  ['lollipop', {}], ['horizontal-lollipop', {}], ['dumbbell', {}], ['dumbbell', { dumbbellOrientation: 'vertical' }], ['dot-plot', {}],
  ['marimekko', {}], ['marimekko', { yAxisPosition: 'right' }], ['marimekko', { barOrientation: 'horizontal' }], ['marimekko-absolute', {}], ['butterfly', {}],
  ['moving-average-line', {}], ['moving-average-scatter', {}], ['range-line', {}], ['step-range-line', {}], ['confidence-line', {}],
] as const) test(`manual ${kind} ${JSON.stringify(patch)} label has a connected leader during and after dragging`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async ({ kind, patch }) => {
    await import('/src/index.css'); await import('/src/App.css')
    const fixture = await import('/src/test-fixtures/directLabels.browser.tsx')
    fixture.render(kind, { ...patch, showDirectLabelLines: false })
  }, { kind, patch })
  const canvas = page.locator('#direct-label-test-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await page.getByRole('button', { name: 'Расположение подписей', exact: true }).click()
  const handle = canvas.locator('.direct-label-handle').first()
  await expect(handle).toBeVisible()
  const box = (await handle.boundingBox())!, shell = (await canvas.boundingBox())!
  const dx = box.x + box.width / 2 > shell.x + shell.width / 2 ? -35 : 35
  const above = kind.startsWith('horizontal-') || kind === 'butterfly' || 'barOrientation' in patch && patch.barOrientation === 'horizontal' || 'dumbbellOrientation' in patch && patch.dumbbellOrientation === 'horizontal'
  const dy = above || box.y + box.height / 2 > shell.y + shell.height / 2 ? -65 : 65
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy, { steps: 4 })
  const hasLeader = async () => {
    const b = (await handle.boundingBox())!
    return canvas.locator('svg path[fill="none"][stroke-linejoin="round"]').evaluateAll((paths, box) => paths.find((node) => {
      const path = node as SVGPathElement, matrix = path.getScreenCTM()
      if (!matrix || path.getTotalLength() < 3) return false
      const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(matrix)
      return end.x >= box.x - 5 && end.x <= box.x + box.width + 5 && end.y >= box.y - 5 && end.y <= box.y + box.height + 5
    })?.getAttribute('d') ?? null, b)
  }
  expect(await hasLeader(), 'leader visible during drag').toBeTruthy()
  if (kind === 'marimekko' && !('barOrientation' in patch)) {
    const id = (await handle.getAttribute('data-label-id'))!.slice(`${kind}:`.length, -2)
    const expected = await page.evaluate(async (id) => {
      const e = await import('/node_modules/.vite-playwright/deps/echarts_core.js')
      const instance = [...document.querySelectorAll('.chart-canvas-shell *')].map((el) => e.getInstanceByDom(el)).find(Boolean)!
      return instance.getOption().graphic.flatMap((group) => group.elements ?? []).find((item) => item.id === `direct-guide-text:${id}`)?.info?.directLabelAnchor
    }, id)
    const starts = await canvas.locator('svg path[fill="none"][stroke-linejoin="round"]').evaluateAll((nodes) => nodes.map((node) => (node.getAttribute('d') ?? '').match(/^M(-?[\d.]+) (-?[\d.]+)/)).filter(Boolean).map((match) => [Number(match![1]), Number(match![2])]))
    expect(expected).toBeDefined()
    expect(starts.some(([x, y]) => Math.hypot(x - expected[0], y - expected[1]) < 1)).toBe(true)
  }
  const revision = await canvas.getAttribute('data-render-revision')
  await page.mouse.up()
  await expect(canvas).not.toHaveAttribute('data-render-revision', revision!)
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const pinnedLeader = await hasLeader()
  expect(pinnedLeader, 'leader visible after drag').toBeTruthy()
  const download = page.waitForEvent('download')
  await page.evaluate(async () => (await import('/src/test-fixtures/directLabels.browser.tsx')).exportSvg())
  const exported = await readFile((await (await download).path())!, 'utf8')
  expect(exported).toContain(pinnedLeader)
})

for (const showLines of [false, true]) test(`cancelling a drag restores the label and leaders, lines ${showLines}`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async (showLines) => {
    await import('/src/index.css'); await import('/src/App.css')
    const fixture = await import('/src/test-fixtures/directLabels.browser.tsx')
    fixture.render('line', { showDirectLabelLines: showLines })
  }, showLines)
  const canvas = page.locator('#direct-label-test-host .chart-canvas-shell')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await page.getByRole('button', { name: 'Расположение подписей', exact: true }).click()
  const handle = canvas.locator('.direct-label-handle').first(), before = (await handle.boundingBox())!
  const paths = canvas.locator('svg path[fill="none"][stroke-linejoin="round"]')
  const initial = await paths.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('d')).sort())
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
  await page.mouse.down()
  await page.mouse.move(before.x + before.width / 2 - 35, before.y + before.height / 2 + 65, { steps: 4 })
  await handle.dispatchEvent('pointercancel', { pointerId: 1 })
  await page.mouse.up()
  const after = (await handle.boundingBox())!
  expect(after.x).toBeCloseTo(before.x, 0)
  expect(after.y).toBeCloseTo(before.y, 0)
  expect(await paths.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('d')).sort())).toEqual(initial)
  await expect(page.getByRole('button', { name: 'Вернуть все подписи автоматически', exact: true })).toBeDisabled()
  const revision = await canvas.getAttribute('data-render-revision')
  await handle.press('Shift+ArrowDown')
  await expect(canvas).not.toHaveAttribute('data-render-revision', revision!)
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  const pinned = (await handle.boundingBox())!
  const pinnedPaths = await paths.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('d')).sort())
  await page.mouse.move(pinned.x + pinned.width / 2, pinned.y + pinned.height / 2)
  await page.mouse.down()
  await page.mouse.move(pinned.x + pinned.width / 2 - 35, pinned.y + pinned.height / 2 + 65, { steps: 4 })
  await handle.dispatchEvent('pointercancel', { pointerId: 1 })
  await page.mouse.up()
  const restored = (await handle.boundingBox())!
  expect(restored.x).toBeCloseTo(pinned.x, 0)
  expect(restored.y).toBeCloseTo(pinned.y, 0)
  expect(await paths.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('d')).sort())).toEqual(pinnedPaths)
  await expect(page.getByRole('button', { name: 'Вернуть все подписи автоматически', exact: true })).toBeEnabled()
})
