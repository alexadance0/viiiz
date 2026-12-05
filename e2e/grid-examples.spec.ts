import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const examples = [
  { name: 'Температура в Нью-Йорке по дням', rows: 3, columns: 1, panel: '2022', kind: 'calendar-heatmap', source: 'NOAA NCEI' },
  { name: 'Ожидания стран G7 на 2025 год', rows: 1, columns: 5, panel: 'Цены обгонят доходы', kind: 'bar', source: 'Ipsos' },
  { name: 'Возрастные пирамиды Китая, Индии и США', rows: 3, columns: 3, panel: 'Китай · 2024', kind: 'butterfly', source: 'World Population Prospects',
    trackRows: ['Китай', 'Индия', 'США'], trackColumns: ['2024', '2050', '2100'] },
  { name: 'Источники электроэнергии в шести странах', rows: 2, columns: 3, panel: 'Франция', kind: 'normalized-stacked-area', source: 'Ember' },
  { name: 'Распределение зарплат дизайнеров', rows: 2, columns: 2, panel: 'Джун', kind: 'bar', source: 'Т—Ж' },
  { name: 'Кому жертвовали через фонды', rows: 1, columns: 3, panel: 'Все', kind: 'horizontal-bar', source: 'Если быть точным' },
  { name: 'Соцсети подростков США', rows: 2, columns: 3, panel: '2014–2015 · Facebook', kind: 'waffle', source: 'Pew Research Center', trackRows: ['2014–2015', '2024'], trackColumns: ['Facebook', 'Instagram', 'Snapchat'],
    colors: ['#305bc7', '#a82872', '#93600e', '#e2dfeb'], counts: [100, 100, 100, 100, 100, 100], accentCounts: [71, 52, 41, 32, 61, 55] },
  { name: 'Медали США на летних Олимпиадах', rows: 1, columns: 6, panel: 'Афины · 2004', kind: 'waffle', source: 'Olympedia',
    colors: ['#bf8c21', '#657f97', '#a45434'], counts: [101, 112, 106, 121, 113, 126] },
]

for (const example of examples) {
  test(`opens and edits the example ${example.name}`, async ({ page }, testInfo) => {
    await page.goto('/editor')
    await page.getByRole('button', { name: example.name, exact: true }).click()
    const paper = page.locator('.multiples-sized-paper')
    const plots = paper.locator(`.chart-canvas-shell[data-chart-kind="${example.kind}"][data-render-status="settled"]`)
    await expect(plots).toHaveCount(example.rows * example.columns, { timeout: 12_000 })
    await expect(paper.locator('[data-composition-text="source"]')).toContainText(example.source)
    await expect(paper.locator('.multiples-grid')).toHaveCSS('grid-template-columns', new RegExp(`^(?:[\\d.]+px ?){${example.columns}}$`))
    if (example.kind === 'calendar-heatmap') {
      await expect(plots.nth(2).locator('svg text').getByText('фев', { exact: true })).toHaveCount(1)
      const scale = paper.locator('[data-composition-color-scale]')
      await expect(scale).toHaveCount(1)
      await expect(scale.locator('text')).toHaveText(['-10 °C', '15 °C', '40 °C'])
      await expect(plots.locator('svg linearGradient')).toHaveCount(0)
      const plot = paper.locator('.multiples-grid')
      const frame = (await plot.boundingBox())!
      expect((await scale.boundingBox())!.y).toBeGreaterThan(frame.y + frame.height)
      const sizes = await plots.evaluateAll((panels) => panels.map((panel) => {
        const squares = [...panel.querySelectorAll<SVGPathElement>('svg path[fill^="#"]:not(defs path)')]
          .map((path) => path.getBBox())
          .filter(({ width, height }) => width > 3 && Math.abs(width - height) < .1)
        return { count: squares.length, size: squares[0]?.width }
      }))
      expect(sizes.map(({ count }) => count)).toEqual([365, 365, 366])
      expect(sizes.every(({ size }) => size != null && Math.abs(size - sizes[0].size!) < .1)).toBe(true)
      const settings = page.locator('details').filter({ has: page.getByText('Легенда композиции', { exact: true }) })
      await settings.locator(':scope > summary').click()
      const scaleBar = scale.locator('rect[fill^="url("]')
      const initialLength = Number(await scaleBar.getAttribute('width'))
      await settings.getByRole('spinbutton', { name: 'Длина шкалы, %', exact: true }).fill('60')
      await settings.getByRole('spinbutton', { name: 'Толщина шкалы, px', exact: true }).fill('18')
      await expect(scaleBar).toHaveAttribute('height', '18')
      expect(Number(await scaleBar.getAttribute('width'))).toBeLessThan(initialLength)
      const position = settings.getByRole('combobox', { name: 'Расположение', exact: true })
      for (const side of ['left', 'right'] as const) {
        await position.selectOption(side)
        await expect(paper.locator('[data-composition-legend]')).toHaveAttribute('data-position', side)
        await expect(scaleBar).toHaveAttribute('width', '18')
        const gridBounds = (await plot.boundingBox())!
        const bar = (await scale.locator('rect[fill^="url("]').boundingBox())!
        expect(bar.height).toBeGreaterThan(gridBounds.height * .45)
        expect(Math.abs(bar.y + bar.height / 2 - (gridBounds.y + gridBounds.height / 2))).toBeLessThan(1)
        if (side === 'left') expect(bar.x + bar.width).toBeLessThan(gridBounds.x)
        else expect(bar.x).toBeGreaterThan(gridBounds.x + gridBounds.width)
      }
      await page.locator('.export-menu > summary').click()
      const download = page.waitForEvent('download')
      await page.getByRole('button', { name: 'Скачать SVG' }).click()
      const svg = await readFile((await (await download).path())!, 'utf8')
      expect(svg).toContain('NOAA NCEI')
      expect(svg).toContain('фев')
      expect(svg).toContain('°C')
      expect(svg).toContain('data-position="right"')
      expect(svg.match(/data-composition-color-scale/g)).toHaveLength(1)
      expect(svg.match(/<linearGradient/g)).toHaveLength(1)
      await page.locator('.export-menu > summary').click()
      const upper = settings.getByRole('spinbutton', { name: 'Верхняя граница' })
      await upper.fill('45')
      await expect(scale).toContainText('45 °C')
      await upper.fill('40')
      await position.selectOption('bottom')
      const toggle = settings.getByRole('checkbox', { name: 'Общая легенда', exact: true })
      await toggle.press('Space')
      await expect(scale).toHaveCount(0)
      await expect(plots.locator('svg linearGradient')).toHaveCount(3)
      await toggle.press('Space')
      await expect(scale).toHaveCount(1)
      await expect(plots.locator('svg linearGradient')).toHaveCount(0)
    }
    if (example.kind === 'normalized-stacked-area' || example.kind === 'horizontal-bar') {
      const isArea = example.kind === 'normalized-stacked-area'
      const starts = await plots.evaluateAll((panels, area) => panels.map((panel) => {
        const bounds = panel.getBoundingClientRect()
        const selector = area ? 'svg path[stroke="#55515e"]' : 'svg path[fill="#317774"]'
        const marks = [...panel.querySelectorAll(selector)].map((mark) => mark.getBoundingClientRect())
        const relevant = area ? marks.filter(({ width, height }) => width > bounds.width / 2 && height < 1) : marks
        return Math.min(...relevant.map(({ left }) => left)) - bounds.left
      }), isArea)
      if (isArea) expect(starts[0]).toBeGreaterThan(10)
      for (const [index, start] of starts.entries()) {
        if (!isArea || index % 3 !== 0) expect(Math.abs(start), `panel ${index + 1} inset in pixels`).toBeLessThan(1)
      }
      if (!isArea) await expect(paper.locator('.multiples-category-label')).toHaveCount(10)
    }
    if (example.colors) {
      const marks = example.colors.map((color) => `svg path[fill="${color}"]`).join(', ')
      const cells = await plots.evaluateAll((panels, selector) => panels.map((panel) =>
        [...panel.querySelectorAll(selector)].map((cell) => {
          const { width, height } = cell.getBoundingClientRect()
          return { width, height, color: cell.getAttribute('fill') }
        }),
      ), marks)
      expect(cells.map((panel) => panel.length)).toEqual(example.counts)
      if (example.accentCounts) expect(cells.map((panel) => panel.filter(({ color }) => color !== '#e2dfeb').length)).toEqual(example.accentCounts)
      const size = cells[0][0].width
      expect(size).toBeGreaterThan(0)
      expect(cells.flat().every(({ width, height }) => Math.abs(width - size) < .1 && Math.abs(height - size) < .1)).toBe(true)
    }
    if (process.env.GRID_EXAMPLE_SCREENSHOTS) await paper.screenshot({ path: testInfo.outputPath('grid.png') })

    if (example.trackRows) {
      const rowHeadings = paper.locator('[data-track-heading="row"]')
      const columnHeadings = paper.locator('[data-track-heading="column"]')
      await expect(rowHeadings).toHaveText(example.trackRows)
      await expect(columnHeadings).toHaveText(example.trackColumns!)
      await expect(plots.locator('svg text').filter({ hasText: new RegExp(`^${example.panel}$`) })).toHaveCount(0)
      if (example.kind === 'butterfly') {
        await page.locator('.export-menu > summary').click()
        const download = page.waitForEvent('download')
        await page.getByRole('button', { name: 'Скачать SVG' }).click()
        const svg = await readFile((await (await download).path())!, 'utf8')
        expect(svg).toContain('data-track-heading="row"')
        expect(svg).toContain('data-track-heading="column"')
        expect(svg).not.toContain('Китай · 2024')
      }
      await page.getByRole('tab', { name: 'Расположение' }).click()
      await page.getByText('Заголовки рядов и колонок', { exact: true }).click()
      const fields = page.locator('.multiples-track-headings-fields')
      await fields.getByRole('textbox', { name: 'Ряд 1' }).fill('Первый ряд')
      await expect(rowHeadings.first()).toHaveText('Первый ряд')
      await page.getByRole('checkbox', { name: 'Показывать заголовки рядов и колонок' }).press('Space')
      await expect(rowHeadings).toHaveCount(0)
      await expect(columnHeadings).toHaveCount(0)
    }

    await page.getByRole('button', { name: `Выбрать график 1: ${example.panel}`, exact: true }).click()
    const panel = paper.locator('.multiples-cell.selected')
    if (example.kind === 'calendar-heatmap') {
      const canvas = panel.locator('.chart-canvas-shell')
      await expect(canvas).toHaveAttribute('data-render-status', 'settled')
      const cells = canvas.locator('svg path[fill^="#"]:not(defs path)')
      const renders = await canvas.evaluateHandle((element) => {
        const changes: string[] = []
        new MutationObserver(() => changes.push(element.getAttribute('data-render-status') ?? ''))
          .observe(element, { attributes: true, attributeFilter: ['data-render-status'] })
        return changes
      })
      const first = (await cells.nth(0).boundingBox())!
      const second = (await cells.nth(1).boundingBox())!
      await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2)
      await expect(page.getByRole('tooltip')).toContainText('1 января 2022 г.')
      await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2)
      await expect(page.getByRole('tooltip')).toContainText('2 января 2022 г.')
      expect(await renders.jsonValue()).toEqual([])
      await page.mouse.click(second.x + second.width / 2, second.y + second.height / 2)
      await expect(page.locator('.series-editor')).toContainText('Максимальная температура')
      await expect(canvas).toHaveAttribute('data-render-status', 'settled')
      await page.mouse.click(second.x + second.width / 2, second.y + second.height / 2)
      await expect(page.locator('.element-editor')).toContainText('2 января 2022 г.')
      await page.getByRole('button', { name: 'Снять выделение элемента' }).click()
    }
    await panel.locator('.chart-canvas svg text').filter({ hasText: new RegExp(`^${example.panel}$`) }).click()
    await panel.locator('.canvas-rich-text-content').fill('Редактируемый заголовок')
    await expect(page.locator('.multiples-panel-name').first()).toContainText('Редактируемый заголовок')
  })
}

test('a manually added calendar joins the temperature example’s shared color scale', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  await page.getByRole('button', { name: 'Температура в Нью-Йорке по дням', exact: true }).click()
  await page.getByRole('button', { name: 'Тип графика', exact: true }).click()
  await page.getByRole('button', { name: '2 колонки, 2 ряда', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить график в ячейку 4', exact: true }).click()
  await page.getByRole('button', { name: 'Календарная теплокарта', exact: true }).click()
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  await page.getByRole('combobox', { name: 'Раскладка календаря' }).selectOption('month-days')
  await page.getByRole('button', { name: 'Вся композиция', exact: true }).click()
  await page.getByText('Легенда композиции', { exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Тип шкалы', exact: true })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Маркер', exact: true })).toHaveCount(0)
  const paper = page.locator('.multiples-paper')
  const plots = paper.locator('.chart-canvas-shell[data-chart-kind="calendar-heatmap"][data-render-status="settled"]')
  await expect(plots).toHaveCount(4)
  await expect(plots.locator('svg linearGradient')).toHaveCount(0)
  await expect(paper.locator('[data-composition-color-scale] text')).toHaveText(['-10 °C', '15 °C', '40 °C'])
})

test('a standalone calendar uses the full canvas and fits its right color scale', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  await page.getByRole('button', { name: 'Температура в Нью-Йорке по дням', exact: true }).click()
  await page.getByRole('button', { name: 'Тип графика', exact: true }).click()
  await page.getByRole('button', { name: 'Один график', exact: true }).click()
  await page.getByRole('combobox', { name: 'Дата', exact: true }).selectOption('Дата')
  await page.getByRole('combobox', { name: 'Показатель', exact: true }).selectOption('Максимальная температура')
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  const scaleSettings = page.locator('details').filter({ has: page.locator('summary', { hasText: /^Цветовая шкала$/ }) })
  if (!await scaleSettings.evaluate((details: HTMLDetailsElement) => details.open)) await scaleSettings.locator('summary').click()
  await page.getByRole('combobox', { name: 'Положение шкалы', exact: true }).selectOption('right')
  const canvas = page.locator('.canvas-paper .chart-canvas-shell')
  const scale = canvas.locator('svg [fill^="url("]')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await expect(canvas).toHaveCSS('width', '1100px')
  await expect(scale).toHaveCount(1)
  const calendarBounds = (await canvas.boundingBox())!
  const scaleBounds = (await scale.boundingBox())!
  expect(scaleBounds.x + scaleBounds.width).toBeLessThan(calendarBounds.x + calendarBounds.width)
  const year = canvas.locator('svg text').getByText('2022', { exact: true })
  const month = canvas.locator('svg text').getByText('янв', { exact: true }).first()
  expect((await year.boundingBox())!.y).toBeLessThan((await month.boundingBox())!.y)
  await page.locator('.export-menu > summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG' }).click()
  const svg = await readFile((await (await download).path())!, 'utf8')
  expect(svg).toContain('viewBox="0 0 1100 870"')
  expect(svg).toContain('<linearGradient')
  const showScale = page.getByRole('checkbox', { name: 'Показывать цветовую шкалу' })
  await showScale.press('Space')
  await expect(scale).toHaveCount(0)
  await expect(scaleSettings.getByRole('combobox', { name: 'Тип шкалы', exact: true })).toBeVisible()
  const scalePosition = scaleSettings.getByRole('combobox', { name: 'Положение шкалы', exact: true })
  await expect(scalePosition).toHaveCount(0)
  await showScale.press('Space')
  await expect(scalePosition).toHaveValue('right')
})
