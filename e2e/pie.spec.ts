import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const csv = 'Категория,Значение\nОбразование,45\nЗдоровье,30\nКультура,15\nСпорт,10'
const settled = async (page: import('@playwright/test').Page) => {
  await expect(page.locator('.chart-canvas-shell').first()).toHaveAttribute('data-render-status', 'settled')
  await expect(page.locator('.chart-error')).toHaveCount(0)
}

test('donut settings have no floating footer and keep stage navigation available while scrolling', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'shares.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Кольцевая', exact: true }).click()
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  const sectors = page.locator('.series-settings')
  await expect(sectors.locator(':scope > summary')).toHaveText('Секторы')
  if (!(await sectors.evaluate((element) => element.hasAttribute('open')))) await sectors.locator(':scope > summary').click()
  await expect(sectors.getByRole('spinbutton', { name: 'Размер отверстия, %' })).toBeVisible()
  const education = sectors.getByRole('button', { name: 'Образование', exact: true })
  await education.click()
  await expect(education).toHaveAttribute('aria-expanded', 'true')
  await expect(sectors.locator('[data-series-name="Образование"] .series-editor')).toBeVisible()
  await education.press('Space')
  await expect(education).toHaveAttribute('aria-expanded', 'false')
  const settings = page.locator('details').filter({ has: page.getByText('Подписи секторов', { exact: true }) })
  await expect(page.locator('.palette-settings > summary')).toHaveText('Цвета')
  await expect(settings.getByRole('spinbutton', { name: 'Размер отверстия, %', includeHidden: true })).toHaveCount(0)
  if (!(await settings.evaluate((element) => element.hasAttribute('open')))) await settings.locator(':scope > summary').click()
  await page.getByRole('combobox', { name: 'Положение подписей' }).selectOption('inside')
  await page.getByText('Название категории в подписи', { exact: true }).click()
  const panel = page.locator('.settings-panel')
  const navigation = page.getByRole('navigation', { name: 'Этапы создания графика' })
  const checkNavigation = async () => {
    await expect(panel.locator('.settings-footer')).toHaveCount(0)
    await expect(navigation.getByRole('button', { name: /Тип графика/ })).toBeVisible()
    await expect(navigation.getByRole('button', { name: /Проверка данных/ })).toBeVisible()
  }
  for (const height of [540, 600, 660, 720, 810, 900, 1080]) {
    await page.setViewportSize({ width: 1280, height })
    for (const scrollTop of [0, 150, 10000, 0]) {
      await panel.evaluate((element, top) => { element.scrollTop = top }, scrollTop)
      await checkNavigation()
      await expect.poll(() => panel.evaluate((element) => {
        const shell = element.querySelector('.settings-category-shell')!
        const settings = shell.querySelector('.visual-settings')!
        return settings.getBoundingClientRect().bottom - shell.getBoundingClientRect().bottom
      })).toBeLessThanOrEqual(1)
    }
  }
  await page.getByText('Стиль подписей', { exact: true }).click()
  await checkNavigation()
  await page.getByRole('tab', { name: 'Текст', exact: true }).click()
  await checkNavigation()
  await navigation.getByRole('button', { name: /Тип графика/ }).click()
  await expect(page.getByRole('heading', { name: 'Тип графика', exact: true })).toBeVisible()
  await navigation.getByRole('button', { name: /Проверка данных/ }).click()
  await expect(page.locator('.review-table')).toBeVisible()
})

test('pie and donut support category colors, labels, sector selection and SVG/PNG export', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'shares.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Круговая', exact: true }).click()
  await settled(page)
  await page.waitForTimeout(300)
  await page.screenshot({ path: '/tmp/viiiz-pie-outside.png', fullPage: true })
  await expect(page.locator('.chart-canvas svg text').filter({ hasText: /^45%$/ })).toHaveCount(1)
  await expect(page.locator('.chart-canvas svg path[fill="#9e0142"]')).toHaveCount(1) // sector; legend is off by default
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  await expect(page.getByRole('tab', { name: 'Оси и шкалы', exact: true })).toHaveCount(0)
  await expect(page.locator('.series-style-list')).toContainText('Образование')
  const sector = page.locator('.chart-canvas svg path[fill="#9e0142"]').first()
  // Pick an interior point in the first sector, whose bounding box includes the center.
  const bounds = await page.locator('.chart-canvas svg').boundingBox()
  if (!bounds) throw new Error('No SVG')
  const geometry = await sector.evaluate((path) => ({ d: path.getAttribute('d'), bounds: path.getBoundingClientRect().toJSON() }))
  expect(geometry.d).toContain('A')
  await sector.click({ position: { x: geometry.bounds.width * .7, y: geometry.bounds.height * .4 } })
  await expect(page.locator('.series-editor')).toBeVisible()
  await sector.click({ position: { x: geometry.bounds.width * .7, y: geometry.bounds.height * .4 } })
  await expect(page.locator('.element-editor')).toContainText('Образование')
  await page.getByRole('button', { name: 'Снять выделение', exact: true }).click()
  const sectors = page.locator('.series-settings')
  await expect(sectors.locator(':scope > summary')).toHaveText('Секторы')
  if (!(await sectors.evaluate((details: HTMLDetailsElement) => details.open))) await sectors.locator(':scope > summary').click()
  const share = page.locator('.chart-canvas svg text').filter({ hasText: /^45%$/ })
  const oldShareX = (await share.boundingBox())!.x
  await sectors.getByRole('spinbutton', { name: 'Угол начала, °' }).fill('180')
  await expect(sector).not.toHaveAttribute('d', geometry.d!)
  await expect.poll(async () => (await share.boundingBox())?.x ?? oldShareX).toBeLessThan(oldShareX - 80)
  await expect(page.locator('.palette-settings > summary')).toHaveText('Цвета')
  const sliceSettings = page.locator('.value-label-settings')
  if (!(await sliceSettings.evaluate((details) => details.hasAttribute('open')))) await sliceSettings.locator(':scope > summary').click()
  await page.getByRole('combobox', { name: 'Положение подписей' }).selectOption('inside')
  await settled(page)
  await page.screenshot({ path: '/tmp/viiiz-pie-editor.png', fullPage: true })
  await page.locator('.export-menu > summary').click()
  const svgDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG' }).click()
  const svg = await readFile((await (await svgDownload).path())!, 'utf8')
  expect(svg).toContain('45%')
  expect(svg).toContain('#9e0142')
  const pngDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать PNG' }).click()
  const png = await readFile((await (await pngDownload).path())!)
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  await page.locator('.export-menu > summary').click()
  await page.getByRole('navigation', { name: 'Этапы создания графика' }).getByRole('button', { name: /Тип графика/ }).click()
  await page.getByRole('button', { name: 'Кольцевая', exact: true }).click()
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  await expect(sectors.locator(':scope > summary')).toHaveText('Секторы')
  if (!(await sectors.evaluate((element) => element.hasAttribute('open')))) await sectors.locator(':scope > summary').click()
  const donutSector = page.locator('.chart-canvas svg path[fill="#9e0142"]').first()
  const beforeMove = await donutSector.getAttribute('d')
  const educationRow = sectors.getByRole('button', { name: 'Образование', exact: true })
  if (await educationRow.getAttribute('aria-expanded') === 'false') await educationRow.click()
  await sectors.getByRole('button', { name: 'Переместить Образование ниже' }).click()
  await expect(sectors.locator('.series-name-button').first()).toHaveText('Здоровье')
  await expect(donutSector).not.toHaveAttribute('d', beforeMove!)
  const beforeResize = await donutSector.getAttribute('d')
  const hole = sectors.getByRole('spinbutton', { name: 'Размер отверстия, %' })
  await hole.fill('70')
  await hole.press('Tab')
  await settled(page)
  await expect(donutSector).not.toHaveAttribute('d', beforeResize!)
  const donutPath = await donutSector.getAttribute('d')
  expect((donutPath?.match(/A/g) ?? []).length).toBe(2)
  await page.screenshot({ path: '/tmp/viiiz-donut-editor.png', fullPage: true })
  await page.getByRole('tab', { name: 'Текст', exact: true }).click()
  await page.getByText('Общий стиль текста', { exact: true }).click()
  await page.getByRole('combobox', { name: 'Шрифт всех надписей', exact: true }).selectOption({ label: 'Georgia' })
  await expect.poll(() => page.locator('.chart-canvas svg text').evaluateAll((texts) => texts.filter((text) => text.textContent?.trim()).every((text) => text.getAttribute('style')?.includes('Georgia') || text.getAttribute('font-family')?.includes('Georgia')))).toBe(true)
  expect(errors).toEqual([])
})

test('pie and donut render and export together in multiples', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'shares.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Сетка графиков', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить график в ячейку 1' }).click()
  await page.getByRole('button', { name: 'Круговая', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить график в ячейку 2' }).click()
  await page.getByRole('button', { name: 'Кольцевая', exact: true }).click()
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  await expect(page.locator('.multiples-cell .chart-canvas-shell[data-plot-kind="pie"][data-render-status="settled"]')).toHaveCount(2)
  await expect(page.locator('.multiples-cell svg text').filter({ hasText: /^45%$/ })).toHaveCount(2)
  await page.screenshot({ path: '/tmp/viiiz-pie-multiples.png', fullPage: true })
  await page.locator('.export-menu > summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG' }).click()
  const content = await readFile((await (await download).path())!, 'utf8')
  expect((content.match(/45%/g) ?? []).length).toBe(2)
})

for (const [label, kind] of [['Круговая', 'pie'], ['Кольцевая', 'donut']] as const) {
  test(`${kind} keeps labels for every small sector inside and in SVG export`, async ({ page }) => {
    await page.goto('/editor')
    const data = 'Категория,Значение\nОсновная,91\n' + Array.from({ length: 9 }, (_, index) => `Категория ${index + 1},1`).join('\n')
    await page.locator('.upload-card input').setInputFiles({ name: 'small-shares.csv', mimeType: 'text/csv', buffer: Buffer.from(data) })
    await page.getByRole('button', { name: /Выбрать график/ }).click()
    await page.getByRole('button', { name: label, exact: true }).click()
    await page.getByRole('button', { name: 'Настроить оформление' }).click()
    const details = page.locator('details').filter({ has: page.getByText('Подписи секторов', { exact: true }) })
    if (!(await details.evaluate((element) => element.hasAttribute('open')))) await details.locator(':scope > summary').click()
    await page.getByRole('combobox', { name: 'Положение подписей' }).selectOption('inside')
    await page.getByText('Название категории в подписи', { exact: true }).click()
    await expect(page.locator('.chart-canvas svg text').filter({ hasText: /^\d+(?:,\d+)?%$/ })).toHaveCount(10)
    await expect(page.locator('.canvas-paper .chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
    await page.locator('.export-menu > summary').click()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Скачать SVG' }).click()
    const svg = await readFile((await (await download).path())!, 'utf8')
    expect((svg.match(/>1%<\/text>/g) ?? []).length).toBe(9)
  })
}

test('wraps long outside labels beside the sectors and keeps the wrapping in SVG', async ({ page }) => {
  await page.goto('/editor')
  const data = 'Категория,Значение\nЭкономическая и политическая нестабильность,36\nПроблемы с клиентами и спросом,28\nНалоги и законодательство,20\nДругие причины,16'
  await page.locator('.upload-card input').setInputFiles({ name: 'long-pie-labels.csv', mimeType: 'text/csv', buffer: Buffer.from(data) })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  for (const [i, label] of ['Круговая', 'Кольцевая'].entries()) {
    if (i) await page.getByRole('button', { name: 'Тип графика', exact: true }).click()
    await page.getByRole('button', { name: label, exact: true }).click()
    await page.getByRole('button', { name: 'Настроить оформление' }).click()
    const chart = page.locator('.canvas-paper .chart-canvas-shell')
    await expect(chart).toHaveAttribute('data-render-status', 'settled')
    await expect(chart.locator('svg text').filter({ hasText: /Экономическая/ })).toBeVisible()
    const geometry = await chart.locator('.chart-canvas svg').evaluate((svg) => {
      const sector = [...svg.querySelectorAll('path')].find((path) => path.getAttribute('fill') === '#9e0142')!.getBoundingClientRect()
      const label = [...svg.querySelectorAll('text')].find((node) => node.textContent?.includes('Экономическая'))!.getBoundingClientRect()
      return label.left >= sector.right || label.right <= sector.left
    })
    expect(geometry).toBe(true)
    await chart.screenshot({ path: `/tmp/viiiz-wrapped-${i}.png` })
  }
  await page.locator('.export-menu > summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG' }).click()
  const svg = await readFile((await (await download).path())!, 'utf8')
  expect(svg).toContain('Экономическая')
  expect(svg).not.toContain('Экономическая и политическая нестабильность</text>')
})

for (const kind of ['Круговая', 'Кольцевая']) test(`Трудности бизнеса: ${kind.toLowerCase()} сохраняет все подписи после уменьшения и экспорта`, async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 1000 })
  await page.goto('/editor')
  const example = await page.evaluate(async () => {
    const { entrepreneurshipDifficultiesDemoTable: table } = await import('/src/core/demoData.ts')
    return [...new Set(table.rows.map((row) => String(row.Категория)))]
  })
  await page.getByRole('button', { name: 'Трудности бизнеса', exact: true }).click()
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: kind, exact: true }).click()
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  const chart = page.locator('.canvas-paper .chart-canvas-shell')
  const svg = chart.locator('.chart-canvas svg').first()
  const check = async (source?: string) => {
    const results = await svg.evaluate((preview, { example, source }) => {
      const svg = source ? document.importNode(new DOMParser().parseFromString(source, 'image/svg+xml').documentElement, true) as unknown as SVGSVGElement : preview
      if (source) {
        svg.style.position = 'absolute'
        svg.style.inset = '0 auto auto 0'
        document.body.append(svg)
      }
      try {
        const canvas = svg.getBoundingClientRect()
        const nodes = [...svg.querySelectorAll('text')]
        const percent = /^\d+(?:[,.]\d+)?\s*%$/
        const values = nodes.filter((node) => percent.test(node.textContent ?? ''))
        const style = (node: SVGTextElement) => {
          const { fontSize, fontWeight } = getComputedStyle(node)
          return `${fontSize}/${fontWeight}`
        }
        const valueStyles = new Set(values.map(style))
        const labels = nodes.filter((node) => valueStyles.has(style(node)))
        const text = labels.map((node) => node.textContent).join('').replace(/\s/g, '')
        const chartMarks = [...svg.querySelectorAll('path[stroke-width="2"]')].filter((path) => path.getAttribute('fill') !== 'none')
        const sectors = chartMarks.map((mark) => mark.getBoundingClientRect())
        const left = Math.min(...sectors.map(({ left }) => left))
        const right = Math.max(...sectors.map(({ right }) => right))
        const bounds = labels.map((label) => label.getBoundingClientRect())
        const blocks: Array<{ left: number; right: number; top: number; bottom: number }> = []
        let start = 0
        labels.forEach((label, index) => {
          if (!values.includes(label)) return
          const lines = bounds.slice(start, index + 1)
          blocks.push({
            left: Math.min(...lines.map((line) => line.left)), right: Math.max(...lines.map((line) => line.right)),
            top: Math.min(...lines.map((line) => line.top)), bottom: Math.max(...lines.map((line) => line.bottom)),
          })
          start = index + 1
        })
        return {
          count: values.length, sectors: sectors.length,
          complete: example.every((name) => text.includes(name.replace(/\s/g, ''))),
          wrapped: labels.length > example.length * 2,
          outside: bounds.every((label) => label.right <= left || label.left >= right),
          inCanvas: bounds.every((label) => label.top >= canvas.top - 1 && label.bottom <= canvas.bottom + 1 && label.left >= canvas.left - 1 && label.right <= canvas.right + 1),
          separate: blocks.every((a, index) => blocks.slice(index + 1).every((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) <= 1 || Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) <= 1)),
        }
      } finally { if (source) svg.remove() }
    }, { example, source })
    expect(results).toMatchObject({ count: example.length, sectors: example.length, complete: true, outside: true, inCanvas: true, separate: true })
    return results
  }
  await settled(page)
  await check()
  async function reduce(axis: string, delta: number) {
    const handle = page.getByRole('separator', { name: `${axis} области графика`, exact: true })
    const box = (await handle.boundingBox())!
    const scale = await chart.evaluate((element) => element.getBoundingClientRect().width / (element as HTMLElement).offsetWidth)
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - (axis === 'Ширина' ? delta * scale : 0), y - (axis === 'Высота' ? delta * scale : 0), { steps: 8 })
    await page.mouse.up()
    await settled(page)
  }
  const original = await chart.evaluate((element: HTMLElement) => [element.offsetWidth, element.offsetHeight])
  await reduce('Ширина', 450)
  await reduce('Высота', 270)
  const size = await chart.evaluate((element: HTMLElement) => [element.offsetWidth, element.offsetHeight])
  expect(size[0]).toBeLessThan(original[0])
  expect(size[1]).toBeLessThan(original[1])
  expect((await check()).wrapped).toBe(true)
  await chart.screenshot({ path: `/tmp/viiiz-business-${kind}.png` })
  await page.locator('.export-menu > summary').click()
  const svgDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG', exact: true }).click()
  expect((await check(await readFile((await (await svgDownload).path())!, 'utf8'))).wrapped).toBe(true)
  const pngButton = page.getByRole('button', { name: 'Скачать PNG', exact: true })
  if (!await pngButton.isVisible()) await page.locator('.export-menu > summary').click()
  const pngDownload = page.waitForEvent('download')
  await pngButton.click()
  const png = await readFile((await (await pngDownload).path())!)
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(size.map((dimension) => dimension * 2))
})
