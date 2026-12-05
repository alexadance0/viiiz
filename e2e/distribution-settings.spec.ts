import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function openDistribution(page: Page, name: string, grouped = false) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  await page.getByRole('button', { name: 'Распределения', exact: true }).click()
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name, exact: true }).click()
  if (grouped) await page.getByLabel('Разбить цветом по категории').selectOption('region')
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
}

for (const name of ['Box plot', 'Raincloud plot']) {
  test(`${name} separates statistics, observations and category colors`, async ({ page }) => {
    await openDistribution(page, name, true)
    if (name === 'Raincloud plot') {
      const layout = page.locator('.distribution-settings')
      await layout.locator('summary').click()
      await layout.getByRole('combobox', { name: 'Что расположить на оси' }).selectOption('measures')
      await expect(layout.getByRole('spinbutton', { name: 'Сглаживание плотности' })).toHaveCount(0)
    }
    const statistics = page.locator('.distribution-statistics-settings')
    await statistics.locator('summary').click()
    const median = statistics.getByRole('checkbox', { name: 'Показывать медиану' })
    await expect(median).toBeChecked()
    await median.press('Space')
    await expect(median).not.toBeChecked()
    if (name === 'Raincloud plot') {
      await expect(statistics.getByRole('checkbox', { name: 'Показывать диапазон 1,5 IQR' })).toBeVisible()
    }

    const observations = page.locator('.distribution-observations-settings')
    await observations.locator('summary').click()
    if (name === 'Box plot') {
      await expect(observations.getByRole('checkbox', { name: 'Показывать выбросы' })).toBeVisible()
      await observations.getByRole('checkbox', { name: 'Показывать все наблюдения' }).press('Space')
    } else {
      await observations.getByRole('combobox', { name: 'Расположение точек', exact: true }).selectOption('separate')
      await expect(observations.getByRole('combobox', { name: 'Расположение точек', exact: true })).toHaveValue('separate')
    }
    await observations.getByRole('spinbutton', { name: 'Размер точек, px' }).fill('13')

    const categories = page.locator('.distribution-categories-settings')
    await categories.locator('summary').click()
    await expect(categories.getByLabel('Подпись категории Север')).toBeVisible()
    await expect(categories.getByRole('button', { name: 'Цвет категории Север' })).toHaveCount(0)

    await expect(page.locator('.value-label-settings > summary')).toHaveText('Подписи')
    const colors = page.locator('.palette-settings')
    await colors.locator(':scope > summary').click()
    await colors.getByRole('button', { name: 'Цвет категории Север', exact: true }).click()
    await page.getByRole('button', { name: 'Цвет #36a476', exact: true }).click()
    await page.keyboard.press('Escape')
    const canvas = page.locator('.chart-canvas-shell[data-plot-kind="distribution"]')
    await expect(canvas.locator('svg path[fill="#36a476" i]').first()).toBeVisible()
    if (name === 'Raincloud plot') {
      const density = page.locator('.distribution-density-settings')
      await expect(density.locator(':scope > summary')).toHaveText('Плотность')
      await density.locator(':scope > summary').click()
      const fill = canvas.locator('svg path[fill="#36a476" i][fill-opacity="0.2"]').first()
      await expect(fill).toBeVisible()
      const before = await fill.getAttribute('d')
      const smoothing = density.getByRole('spinbutton', { name: 'Сглаживание плотности' })
      await smoothing.fill('0.35')
      await smoothing.press('Tab')
      await expect(fill).not.toHaveAttribute('d', before!)
    }
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  })
}

test('Histogram keeps intervals, counting, labels and fill controls separate', async ({ page }) => {
  await openDistribution(page, 'Histogram')
  const bins = page.locator('.histogram-interval-settings')
  await bins.locator('summary').click()
  await bins.getByRole('combobox', { name: 'Режим подсчёта' }).selectOption('percent')
  await bins.getByRole('spinbutton', { name: 'Количество интервалов' }).fill('7')
  await expect(bins.getByRole('spinbutton', { name: 'Начало диапазона' })).toBeVisible()
  await expect(bins.getByRole('spinbutton', { name: 'Конец диапазона' })).toBeVisible()

  const labels = page.locator('.value-label-settings')
  await labels.locator(':scope > summary').click()
  const showLabels = labels.getByRole('checkbox', { name: 'Показывать подписи значений' })
  if (!(await showLabels.isChecked())) await showLabels.press('Space')
  await expect(labels.getByRole('combobox', { name: 'Что показывать' })).toHaveValue('count')
  const bars = page.locator('.histogram-bars-settings')
  await bars.locator(':scope > summary').click()
  await bars.getByRole('spinbutton', { name: 'Непрозрачность столбцов, %' }).fill('60')
  await bars.getByRole('spinbutton', { name: 'Непрозрачность столбцов, %' }).blur()
  const canvas = page.locator('.chart-canvas-shell[data-plot-kind="distribution"]')
  await expect(canvas).toHaveAttribute('data-render-status', 'settled')
  await page.locator('.export-menu > summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG' }).click()
  const svg = await readFile((await (await download).path())!, 'utf8')
  expect(svg).toContain('fill-opacity="0.6"')
  expect(svg).toMatch(/\d\s*%<\/text>/)
})

for (const name of ['KDE plot', 'Ridgeline plot']) {
  test(`${name} separates density, layout, colors and labels`, async ({ page }) => {
    await openDistribution(page, name, true)
    const ridge = name === 'Ridgeline plot'
    const layout = page.locator('.distribution-settings')
    await expect(layout.locator(':scope > summary')).toHaveText('Компоновка')
    await layout.locator(':scope > summary').click()
    await layout.getByRole('combobox', { name: 'Что расположить на оси' }).selectOption(ridge ? 'categories' : 'measures')

    const colors = page.locator('.palette-settings')
    await colors.locator(':scope > summary').click()
    await colors.getByRole('button', { name: 'Цвет категории Север', exact: true }).click()
    await page.getByRole('button', { name: 'Цвет #36a476', exact: true }).click()
    await page.keyboard.press('Escape')
    const opacityName = { name: 'Непрозрачность заливки, %' }
    await expect(colors.getByRole('spinbutton', opacityName)).toHaveCount(0)
    const fillSettings = page.locator('.fill-settings')
    await fillSettings.locator(':scope > summary').click()
    const opacity = fillSettings.getByRole('spinbutton', opacityName)
    await opacity.fill('55')
    await opacity.press('Tab')
    const canvas = page.locator('.chart-canvas-shell[data-plot-kind="distribution"]')
    const fill = canvas.locator('svg path[fill="#36a476" i][fill-opacity="0.55"]').first()
    await expect(fill).toBeVisible()

    const density = page.locator('.distribution-density-settings')
    await expect(density.locator(':scope > summary')).toHaveText('Плотность')
    await density.locator(':scope > summary').click()
    const initial = await fill.getAttribute('d')
    const smoothing = density.getByRole('spinbutton', { name: 'Сглаживание плотности' })
    await smoothing.fill('0.35')
    await smoothing.press('Tab')
    await expect(fill).not.toHaveAttribute('d', initial!)

    await layout.locator(':scope > summary').click()
    const smoothed = await fill.getAttribute('d')
    if (ridge) {
      const overlap = layout.getByRole('spinbutton', { name: 'Перекрытие рядов, %' })
      await overlap.fill('80')
      await overlap.press('Tab')
      await expect(fill).not.toHaveAttribute('d', smoothed!)
    }
    const horizontal = await fill.getAttribute('d')
    await layout.getByRole('combobox', { name: 'Ориентация' }).selectOption('vertical')
    await expect(fill).not.toHaveAttribute('d', horizontal!)
    await expect(page.locator('.value-label-settings > summary')).toHaveText('Подписи')
    await expect(page.locator('.distribution-statistics-settings > summary')).toBeVisible()
  })
}

for (const [name, marksTitle, sizeLabel] of [
  ['Beeswarm plot', 'Точки', 'Размер точек, px'],
  ['Strip plot', 'Точки', 'Размер точек, px'],
  ['Jitter plot', 'Точки', 'Размер точек, px'],
  ['Counts plot', 'Частоты', 'Базовый размер, px'],
  ['Barcode plot', 'Штрихи', 'Толщина штрихов, px'],
] as const) {
  test(`${name} separates category order, marks, statistics, labels and colors`, async ({ page }) => {
    await openDistribution(page, name, true)
    const canvas = page.locator('.chart-canvas-shell[data-plot-kind="distribution"]')
    const layout = page.locator('.distribution-settings')
    await expect(layout.locator(':scope > summary')).toHaveText('Компоновка')
    await layout.locator(':scope > summary').click()
    const mapping = layout.getByRole('combobox', { name: 'Что расположить на оси' })
    await mapping.selectOption('categories')
    await layout.getByRole('combobox', { name: 'Ориентация' }).selectOption('vertical')
    await expect(layout.locator('.distribution-category-editor')).toHaveCount(0)
    const categories = page.locator('.distribution-categories-settings')
    await expect(categories.locator(':scope > summary')).toHaveText('Категории')
    await categories.locator(':scope > summary').click()
    const order = categories.locator('.distribution-category-name')
    await expect(order.first()).toContainText('Север')
    await categories.getByRole('button', { name: 'Опустить категорию Север' }).click()
    await expect(order.nth(1)).toContainText('Север')
    const visible = categories.getByRole('checkbox', { name: 'Показывать категорию Север' })
    await visible.press('Space')
    await expect(visible).not.toBeChecked()
    await visible.press('Space')
    await expect(visible).toBeChecked()

    const marks = page.locator('.distribution-marks-settings')
    await expect(marks.locator(':scope > summary')).toHaveText(marksTitle)
    await marks.locator(':scope > summary').click()
    const size = marks.getByRole('spinbutton', { name: sizeLabel, exact: true })
    await size.fill(name === 'Barcode plot' ? '4' : '14')
    await size.press('Tab')
    if (name === 'Jitter plot') await expect(marks.getByRole('spinbutton', { name: 'Разброс точек' })).toBeVisible()

    const statistics = page.locator('.distribution-statistics-settings')
    await statistics.locator(':scope > summary').click()
    const centralLine = statistics.getByRole('checkbox', { name: 'Показывать центральную линию' })
    await expect(centralLine).not.toBeChecked()
    await centralLine.press('Space')
    await statistics.getByRole('combobox', { name: 'Значение центральной линии' }).selectOption('mean')
    const lineWidth = statistics.getByRole('spinbutton', { name: 'Толщина линии, px' })
    await lineWidth.fill('6')
    await lineWidth.press('Tab')
    await expect(canvas.locator('svg path[stroke-width="6"]')).not.toHaveCount(0)
    await centralLine.press('Space')
    await expect(canvas.locator('svg path[stroke-width="6"]')).toHaveCount(0)

    const labels = page.locator('.value-label-settings')
    await expect(labels.locator(':scope > summary')).toHaveText('Подписи')
    await labels.locator(':scope > summary').click()
    await labels.getByRole('textbox', { name: 'Подпись категории Север' }).fill('Северный округ')
    await expect(canvas.locator('svg text').filter({ hasText: /^Северный округ$/ })).toBeVisible()

    await layout.locator(':scope > summary').click()
    await mapping.selectOption('measures')
    const colors = page.locator('.palette-settings')
    await colors.locator(':scope > summary').click()
    await colors.getByRole('button', { name: 'Цвет категории Север', exact: true }).click()
    await page.getByRole('button', { name: 'Цвет #36a476', exact: true }).click()
    await page.keyboard.press('Escape')
    const paint = name === 'Barcode plot' ? 'stroke' : 'fill'
    await expect(canvas.locator(`svg path[${paint}="#36a476" i]`)).not.toHaveCount(0)
  })
}
