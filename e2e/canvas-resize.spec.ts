import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function openProject(page: Page, multiples = false) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/editor')
  const file = await page.evaluate(async (multiples) => {
    const { createDefaultChartConfig } = await import('/src/entities/chart/model/defaultChartConfig.ts')
    const { serializeProject } = await import('/src/features/projects/project.ts')
    const { compileNativeWaterfallScene } = await import('/src/features/chart-types/waterfall/compiler.ts')
    const config = { ...createDefaultChartConfig(), kind: 'waterfall' as const, xField: 'x', yField: 'value', yFields: ['value'], canvasWidth: multiples ? 1300 : 1000, canvasHeight: 650, title: 'Размер области графика', subtitle: '', note: 'Примечание', source: '', showXAxisTitle: false, showYAxisTitle: false, showValues: true }
    const table = { name: 'waterfall', columns: ['x', 'value'], rows: [{ x: 'Начало', value: 100 }, { x: 'Рост', value: 30 }, { x: 'Снижение', value: -20 }] }
    const first = compileNativeWaterfallScene(table, config).plot.marks[0].legacyKey
    config.elementStyles = { [first]: { color: '#202027' } }
    if (multiples) Object.assign(config, { multiples: { columns: 2, rows: 1, gap: 24, panels: [{ id: 'one', config: { ...config, title: 'Первый' } }, { id: 'two', config: { ...config, title: 'Второй' } }] } })
    return serializeProject({ format: 'viiiz-project', version: 1, updatedAt: new Date().toISOString(), step: 'design', multiplesMode: multiples, types: { x: 'text', value: 'number' }, table, config })
  }, multiples)
  await expect(page.getByLabel('Открыть файл проекта', { exact: true })).toBeEnabled()
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'resize.viiiz', mimeType: 'application/json', buffer: Buffer.from(file) })
  await expect(page.locator('.canvas-paper .chart-canvas-shell').first()).toHaveAttribute('data-render-status', 'settled')
}
async function drag(page: Page, axis: 'Ширина' | 'Высота', delta: number, canvas: string, cancel = false) {
  const root = page.locator(canvas)
  const size = await root.evaluate((element) => ({ width: parseFloat((element as HTMLElement).style.width), height: parseFloat((element as HTMLElement).style.height) }))
  const scale = (await root.boundingBox())!.width / size.width
  const handle = page.getByRole('separator', { name: `${axis} области графика`, exact: true })
  const box = (await handle.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + (axis === 'Ширина' ? delta * scale : 0), box.y + box.height / 2 + (axis === 'Высота' ? delta * scale : 0), { steps: 8 })
  const preview = page.locator('.canvas-resize-preview')
  await expect(preview).toHaveText(axis === 'Ширина' ? new RegExp(`^${size.width + delta} ×`) : new RegExp(`× ${size.height + delta} px$`))
  const previewText = await preview.innerText()
  if (cancel) await page.keyboard.press('Escape')
  await page.mouse.up()
  return previewText
}

test('canvas handles resize the plot, preserve typography, undo once, cancel, save and export', async ({ page }) => {
  await openProject(page)
  const root = page.locator('.canvas-paper .chart-canvas-shell')
  const titleSize = await root.locator('svg text').filter({ hasText: /^Размер области графика$/ }).evaluate((text) => getComputedStyle(text).fontSize)
  await expect(page.getByRole('separator', { name: 'Высота области графика', exact: true })).toBeVisible()
  await drag(page, 'Высота', 80, '.canvas-paper .chart-canvas-shell')
  await expect(root).toHaveCSS('height', '730px')
  await expect(page.getByLabel('Размер холста', { exact: true })).toHaveText('1000 × 730 px')
  await expect(root).toHaveCSS('width', '1000px')
  await expect(root.locator('svg text').filter({ hasText: /^Размер области графика$/ })).toHaveCSS('font-size', titleSize)
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect(root).toHaveCSS('height', '650px')
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expect(root).toHaveCSS('height', '730px')
  await drag(page, 'Ширина', 100, '.canvas-paper .chart-canvas-shell', true)
  await expect(root).toHaveCSS('width', '1000px')
  await page.getByRole('separator', { name: 'Ширина области графика', exact: true }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(root).toHaveCSS('width', '1010px')
  await expect(page.locator('.project-name small')).toContainText('Сохранено в браузере')
  await page.reload()
  await expect(root).toHaveCSS('width', '1010px')
  await expect(root).toHaveCSS('height', '730px')
  await expect(root).toHaveAttribute('data-render-status', 'settled')
  await page.locator('.export-menu > summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG', exact: true }).click()
  const svg = await readFile((await (await download).path())!, 'utf8')
  expect(svg).toContain('width="1010"')
  expect(svg).toContain('height="730"')
  expect(svg).not.toMatch(/plot-resize|NaN|Infinity/)
  const pngButton = page.getByRole('button', { name: 'Скачать PNG', exact: true })
  if (!await pngButton.isVisible()) await page.locator('.export-menu > summary').click()
  const pngDownload = page.waitForEvent('download')
  await pngButton.click()
  const png = await readFile((await (await pngDownload).path())!)
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2020, 1460])
  if (await page.locator('.export-menu[open]').count()) await page.locator('.export-menu > summary').click()
  await root.screenshot({ path: '/tmp/viiiz-resized-canvas.png' })
  await page.locator('.paper-frame').screenshot({ path: '/tmp/viiiz-resize-controls.png' })
})

test('narrowing the plot grows the canvas around wrapped headings', async ({ page }) => {
  await openProject(page)
  const gridHeight = () => page.locator('.canvas-paper .chart-canvas svg').evaluate((svg) => {
    const rects = [...svg.querySelectorAll<SVGPathElement>('path[stroke="#d9d7df"]')].map((path) => path.getBBox()).filter((rect) => rect.width > 100)
    return Math.max(...rects.map((rect) => rect.y + rect.height)) - Math.min(...rects.map((rect) => rect.y))
  })
  const before = await gridHeight()
  const preview = await drag(page, 'Ширина', -500, '.canvas-paper .chart-canvas-shell')
  await expect(page.getByLabel('Размер холста', { exact: true })).toHaveText(preview)
  const root = page.locator('.canvas-paper .chart-canvas-shell')
  await expect(root).toHaveAttribute('data-render-status', 'settled')
  await expect(root).toHaveCSS('width', '500px')
  expect(Math.abs(await gridHeight() - before)).toBeLessThanOrEqual(2)
  expect(await root.evaluate((element) => Number.parseFloat((element as HTMLElement).style.height))).toBeGreaterThan(650)
})

test('the corner handle commits the preview when shrinking and enlarging an auto-fitted canvas', async ({ page }) => {
  await openProject(page)
  const root = page.locator('.canvas-paper .chart-canvas-shell')
  const handle = page.getByRole('button', { name: 'Ширина и высота области графика', exact: true })
  const preview = page.locator('.canvas-resize-preview')
  for (const [width, height] of [[805, 500], [1000, 650]]) {
    await expect(root).toHaveAttribute('data-render-status', 'settled')
    const current = await root.evaluate((element) => ({
      width: (element as HTMLElement).offsetWidth,
      height: (element as HTMLElement).offsetHeight,
      renderedWidth: element.getBoundingClientRect().width,
    }))
    const scale = current.renderedWidth / current.width
    const box = (await handle.boundingBox())!
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + (width - current.width) * scale, y + (height - current.height) * scale)
    await expect.poll(async () => {
      const [previewWidth, previewHeight] = (await preview.innerText()).split(' × ').map((part) => parseInt(part, 10))
      return Math.max(Math.abs(width - previewWidth), Math.abs(height - previewHeight))
    }).toBeLessThanOrEqual(1)
    const expected = await preview.innerText()
    await page.mouse.up()
    await expect(page.getByLabel('Размер холста', { exact: true })).toHaveText(expected)
  }
})

test('the same canvas handles resize a composition without altering individual track dividers', async ({ page }) => {
  await openProject(page, true)
  const root = page.locator('.multiples-paper')
  await expect(page.getByRole('separator', { name: 'Ширина области графика', exact: true })).toHaveCount(1)
  await drag(page, 'Высота', 60, '.multiples-paper')
  await expect(root).toHaveCSS('height', '710px')
  await page.getByRole('separator', { name: 'Ширина области графика', exact: true }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(root).toHaveCSS('width', '1310px')
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect(root).toHaveCSS('width', '1300px')
  await expect(root).toHaveCSS('height', '710px')
  await root.screenshot({ path: '/tmp/viiiz-resized-composition.png' })
})

test('waterfall start color overrides the old individual color and connector controls persist', async ({ page }) => {
  await openProject(page)
  await page.locator('.waterfall-colors > summary').click()
  await page.getByRole('button', { name: 'Цвет: Начало', exact: true }).click()
  await page.getByRole('button', { name: 'Цвет #36a476', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.canvas-paper svg path[fill="#36a476" i]')).toHaveCount(2)
  const controls = page.locator('.waterfall-connectors')
  await controls.locator(':scope > summary').click()
  await controls.getByLabel('Толщина, px', { exact: true }).fill('3')
  await controls.getByRole('group', { name: 'Тип линии соединителя', exact: true }).getByRole('radio', { name: 'Сплошная' }).check()
  await expect(page.locator('.canvas-paper svg path[stroke="#8a8791"][stroke-width="3"]')).toHaveCount(3)
  await controls.getByRole('checkbox', { name: 'Показывать соединители', exact: true }).press('Space')
  await expect(page.locator('.canvas-paper svg path[stroke="#8a8791"]')).toHaveCount(0)
  await controls.getByRole('checkbox', { name: 'Показывать соединители', exact: true }).press('Space')
  await expect(page.locator('.canvas-paper svg path[stroke="#8a8791"][stroke-width="3"]')).toHaveCount(3)
  await expect(page.locator('.project-name small')).toContainText('Сохранено в браузере')
  await page.reload()
  await expect(page.locator('.canvas-paper svg path[fill="#36a476" i]')).toHaveCount(2)
  await expect(page.locator('.canvas-paper svg path[stroke="#8a8791"][stroke-width="3"]')).toHaveCount(3)
})

for (const multiples of [false, true]) test(`resize controls share square styling and an unobstructed workspace (${multiples ? 'composition' : 'single'})`, async ({ page }) => {
  await openProject(page, multiples)
  await expect(page.locator('.stage-toolbar,.stage-hint')).toHaveCount(0)
  await expect(page.getByLabel('Размер холста', { exact: true })).toHaveText(`${multiples ? 1300 : 1000} × 650 px`)
  const screenHeight = page.viewportSize()!.height
  for (const selector of ['.stage', '.settings-panel']) {
    const box = (await page.locator(selector).boundingBox())!
    expect(box.y + box.height).toBeCloseTo(screenHeight, 0)
  }
  const thickness = await page.locator('.plot-resize-controls').evaluate((controls) => {
    const style = (axis: string) => getComputedStyle(controls.querySelector(`.${axis}`)!, '::after')
    return [style('width').borderRightWidth, style('height').borderBottomWidth, style('both').borderRightWidth]
  })
  expect(thickness[0]).toBe(thickness[2])
  expect(thickness[1]).toBe(thickness[2])
  const viewport = page.locator(multiples ? '.multiples-viewport' : '.canvas-paper > .chart-canvas-viewport')
  const stage = await page.locator('.stage').boundingBox()
  const bounds = await viewport.boundingBox()
  expect(bounds!.y).toBeCloseTo(stage!.y, 0)
  expect(bounds!.height).toBeCloseTo(stage!.height, 0)
  for (const axis of ['width', 'height', 'both']) {
    const handle = page.locator(`.plot-resize-handle.${axis}`)
    expect(await handle.evaluate((element) => getComputedStyle(element, '::after').borderRadius)).toBe('0px')
    const box = (await handle.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(bounds!.x)
    expect(box.y).toBeGreaterThanOrEqual(bounds!.y)
    expect(box.x + box.width).toBeLessThanOrEqual(bounds!.x + bounds!.width)
    expect(box.y + box.height).toBeLessThanOrEqual(bounds!.y + bounds!.height)
  }
  await page.locator('.stage').screenshot({ path: `/tmp/viiiz-clean-workspace-${multiples ? 'composition' : 'single'}.png` })
})

for (const multiples of [false, true]) test(`canvas drag uses a lightweight dimension preview (${multiples ? 'composition' : 'single'})`, async ({ page }) => {
  await openProject(page, multiples)
  const roots = page.locator('.canvas-paper .chart-canvas-shell')
  const revisions = await roots.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-render-pending-revision')))
  const handle = page.getByRole('separator', { name: 'Высота области графика', exact: true })
  const box = (await handle.boundingBox())!
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 30, { steps: 6 })
  const preview = page.locator('.canvas-resize-preview')
  await expect(preview).toBeVisible()
  await expect(preview).toHaveText(/^\d+ × \d+ px$/)
  const firstSize = await preview.textContent()
  await page.mouse.move(x, y + 60, { steps: 6 })
  await expect(preview).not.toHaveText(firstSize!)
  expect(await roots.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-render-pending-revision')))).toEqual(revisions)
  await page.locator('.stage').screenshot({ path: `/tmp/viiiz-resize-placeholder-${multiples ? 'composition' : 'single'}.png` })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(preview).toHaveCount(0)
  await expect(page.locator(multiples ? '.multiples-paper' : '.canvas-paper .chart-canvas-shell')).toHaveCSS('height', '650px')
})

for (const multiples of [false, true]) test(`large resize previews cannot paint over settings or the editor header (${multiples ? 'composition' : 'single'})`, async ({ page }) => {
  await openProject(page, multiples)
  const handle = page.getByRole('button', { name: 'Ширина и высота области графика', exact: true })
  const box = (await handle.boundingBox())!
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 1600, y + 600, { steps: 8 })
  await expect(page.locator('.canvas-resize-preview')).toBeVisible()
  const unobstructed = await page.evaluate(() => {
    const sidebar = document.querySelector('.settings-panel')!.getBoundingClientRect()
    const header = document.querySelector('.topbar')!.getBoundingClientRect()
    return [[sidebar.x + 20, sidebar.y + 260], [header.x + header.width / 2, header.y + header.height / 2]].every(([x, y]) => !document.elementsFromPoint(x, y).some((element) => element.matches('.canvas-is-resizing,.canvas-resize-preview,.plot-resize-controls,.plot-resize-handle')))
  })
  expect(unobstructed).toBe(true)
  const stage = (await page.locator('.stage').boundingBox())!
  const label = (await page.locator('.canvas-resize-preview > span').boundingBox())!
  expect(label.x).toBeGreaterThanOrEqual(stage.x)
  expect(label.x + label.width).toBeLessThanOrEqual(stage.x + stage.width)
  expect(label.y + label.height).toBeLessThanOrEqual(stage.y + stage.height)
  await page.screenshot({ path: `/tmp/viiiz-resize-contained-${multiples ? 'composition' : 'single'}.png` })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('.canvas-resize-preview')).toHaveCount(0)
})
