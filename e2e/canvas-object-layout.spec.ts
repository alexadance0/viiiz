import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createDefaultChartConfig } from '../src/entities/chart/model/defaultChartConfig'
import { parseProject, serializeProject, type EditorProject } from '../src/features/projects/project'

async function savedProject(page: Page) {
  await page.locator('.project-menu>summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать проект', exact: true }).click()
  return parseProject(await readFile((await (await download).path())!, 'utf8'))
}

async function relativeObjects(page: Page, project: EditorProject) {
  return page.evaluate(async ({ config, table }) => {
    const path = '/src/features/editor/model/canvasObjectLayout.ts'
    const { canvasObjectFrame } = await import(path)
    const { plot } = canvasObjectFrame(table, config)
    return [...config.annotations, ...(config.decorations ?? [])].map(item => ({ id: item.id, x: (item.x - plot.x) / plot.width, y: (item.y - plot.y) / plot.height, width: item.width / plot.width }))
  }, project)
}

test('canvas formats and margins preserve text, areas, lines and attached curves through undo and project reload', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const project: EditorProject = {
    format: 'viiiz-project', version: 1, updatedAt: '2026-11-07T00:00:00Z', step: 'design', multiplesMode: false,
    table: { name: 'Layout', columns: ['Категория', 'Значение'], rows: [{ Категория: 'А', Значение: 20 }, { Категория: 'Б', Значение: 40 }] },
    types: { Категория: 'text', Значение: 'number' },
    config: { ...createDefaultChartConfig(), xField: 'Категория', yField: 'Значение', yFields: ['Значение'],
      annotations: [{ id: 'text', x: 200, y: 250, width: 180, fontFamily: 'Onest', fontSize: 18, textAlign: 'left', backgroundColor: 'transparent', borderColor: 'transparent', fragments: [{ id: 'fragment', text: 'Рост', color: '#202027', bold: false, italic: false }] }],
      decorations: [
        { id: 'area', name: 'Период', type: 'area', x: 450, y: 300, width: 180, height: 100, color: '#1923e3', opacity: .2, lineWidth: 0, lineType: 'solid' },
        { id: 'line', name: 'Линия', type: 'line', x: 600, y: 400, width: 100, height: -100, color: '#202027', opacity: 1, lineWidth: 2, lineType: 'solid' },
        { id: 'curve', name: 'Связь', type: 'curved-line', x: 381, y: 270, width: 300, height: 180, color: '#202027', opacity: 1, lineWidth: 2, lineType: 'solid', arrowPlacement: 'end', startAnchor: { annotationId: 'text', side: 'right', position: { x: 1, y: .5 } }, controlPoints: { first: { x: 80, y: 0 }, second: { x: 0, y: -60 } } },
      ],
    },
  }
  await page.goto('/editor')
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'layout.viiiz', mimeType: 'application/json', buffer: Buffer.from(serializeProject(project)) })
  await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  await page.getByRole('tab', { name: 'Аннотации и акценты', exact: true }).click()
  await page.getByRole('button', { name: 'Связь', exact: true }).click()
  await page.getByRole('button', { name: 'Выбрать точку на графике' }).click()
  await page.locator('.annotation-placement-overlay [role=button]').last().click()
  const before = await savedProject(page), relative = await relativeObjects(page, before)
  await page.getByRole('tab', { name: 'Холст', exact: true }).click()
  await page.locator('.canvas-settings>summary').click()
  await page.getByRole('button', { name: /4:5/ }).click()
  const resized = await savedProject(page)
  const relativeResized = await relativeObjects(page, resized)
  relativeResized.forEach((item, index) => { expect(item.x).toBeCloseTo(relative[index].x, 5); expect(item.y).toBeCloseTo(relative[index].y, 5); expect(item.width).toBeCloseTo(relative[index].width, 5) })
  expect(resized.config.decorations![2].endAnchor).toEqual(before.config.decorations![2].endAnchor)
  await page.locator('.spacing-settings>summary').click()
  await page.getByRole('spinbutton', { name: 'Поле холста слева', exact: true }).fill('100')
  await page.getByRole('spinbutton', { name: 'Поле холста слева', exact: true }).press('Tab')
  const inset = await savedProject(page)
  const relativeInset = await relativeObjects(page, inset)
  relativeInset.forEach((item, index) => { expect(item.x).toBeCloseTo(relative[index].x, 5); expect(item.y).toBeCloseTo(relative[index].y, 5) })
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  expect((await savedProject(page)).config.annotations).toEqual(resized.config.annotations)
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'resized.viiiz', mimeType: 'application/json', buffer: Buffer.from(serializeProject(inset)) })
  await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  await page.getByRole('tab', { name: 'Аннотации и акценты', exact: true }).click()
  await page.getByRole('button', { name: 'Связь', exact: true }).click()
  const text = page.locator('[data-annotation-id=text]')
  const arrow = page.locator('.decoration-overlay path.decoration-selection')
  const coordinates = (await arrow.getAttribute('d'))!.match(/-?\d+(?:\.\d+)?/g)!.map(Number)
  const textBox = await text.evaluate(element => ({ x: parseFloat((element as HTMLElement).style.left), width: (element as HTMLElement).offsetWidth }))
  expect(coordinates[0]).toBeCloseTo(textBox.x + textBox.width + 1, 0)
  await page.getByRole('button', { name: 'Выбрать точку на графике' }).click()
  const target = page.locator('.annotation-placement-overlay .annotation-anchor-dot').last()
  expect(coordinates.slice(-2)).toEqual([Number(await target.getAttribute('cx')), Number(await target.getAttribute('cy'))])
  await page.keyboard.press('Escape')
  await page.screenshot({ path: '/tmp/viiiz-reflowed-annotations.png', fullPage: true })
})

test('grid resizing preserves annotation placement and editing does not apply the resize twice', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  await page.getByRole('button', { name: 'Группы респондентов', exact: true }).click()
  await page.getByRole('button', { name: 'Выбранный график', exact: true }).click()
  await page.getByRole('tab', { name: 'Аннотации и акценты', exact: true }).click()
  await page.getByRole('button', { name: 'Текст', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить в центр', exact: true }).click()
  let before = await savedProject(page)
  // Older grid projects have no reference frame; opening them must not move objects or add an undo step.
  const legacy = structuredClone(before)
  delete legacy.config.multiples!.panels[0]!.config.annotationLayout
  legacy.config.multiples!.panels[0]!.config.canvasWidth = 1000
  legacy.config.multiples!.panels[0]!.config.canvasHeight = 750
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'legacy-grid.viiiz', mimeType: 'application/json', buffer: Buffer.from(serializeProject(legacy)) })
  await expect(page.locator('.chart-canvas-shell').first()).toHaveAttribute('data-render-status', 'settled')
  await expect(page.getByRole('button', { name: 'Отменить', exact: true })).toBeDisabled()
  before = await savedProject(page)
  expect(before.config.multiples!.panels[0]!.config.annotations).toEqual(legacy.config.multiples!.panels[0]!.config.annotations)
  const config = before.config.multiples!.panels[0]!.config
  expect(config.annotationLayout).toBeDefined()
  const text = page.locator('.multiples-cell').first().locator('.canvas-annotation')
  const beforeX = Number.parseFloat(await text.evaluate(element => (element as HTMLElement).style.left))
  const frame = config.annotationLayout!
  const relativeX = (beforeX - frame.plot.x) / frame.plot.width
  await page.getByRole('button', { name: 'Вся композиция', exact: true }).click()
  await page.getByRole('tab', { name: 'Расположение', exact: true }).click()
  await page.getByRole('button', { name: '2 колонки, 2 ряда', exact: true }).click()
  const divider = page.getByRole('separator', { name: 'Ширина колонок 1 и 2', exact: true })
  await divider.focus()
  await divider.press('End')
  await expect.poll(async () => Number.parseFloat(await text.evaluate(element => (element as HTMLElement).style.left))).not.toBe(beforeX)
  const resizedX = Number.parseFloat(await text.evaluate(element => (element as HTMLElement).style.left))
  await page.locator('.multiples-panel-name').first().click()
  await page.getByRole('tab', { name: 'Аннотации и акценты', exact: true }).click()
  await page.locator('.annotation-object-select').first().click()
  await page.getByRole('spinbutton', { name: 'Размер, px', exact: true }).fill('19')
  await page.getByRole('spinbutton', { name: 'Размер, px', exact: true }).press('Tab')
  expect(Number.parseFloat(await text.evaluate(element => (element as HTMLElement).style.left))).toBeCloseTo(resizedX, 4)
  const after = (await savedProject(page)).config.multiples!.panels[0]!.config
  expect((after.annotations[0].x - after.annotationLayout!.plot.x) / after.annotationLayout!.plot.width).toBeCloseTo(relativeX, 5)
  await page.screenshot({ path: '/tmp/viiiz-grid-reflowed-annotation.png', fullPage: true })
})
