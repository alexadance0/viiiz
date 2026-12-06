import { expect, test } from '@playwright/test'

test('creates editable grids by measure, group and two matrix dimensions', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({
    name: 'comparison.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Возраст,Страна,Период,Мужчины,Женщины\n20,Китай,Сейчас,11,12\n40,Китай,Сейчас,12,13\n20,Китай,Будущее,8,9\n40,Китай,Будущее,9,10\n20,Индия,Сейчас,20,21\n40,Индия,Сейчас,18,19'),
  })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  const open = page.getByRole('button', { name: 'Создать сетку из данных' })
  const dialog = page.getByRole('dialog', { name: 'Создать сетку из данных' })
  const panels = page.locator('.multiples-cell .chart-canvas-shell[data-render-status="settled"]')
  const titles = page.locator('.multiples-panel-name strong')
  const composition = page.getByRole('group', { name: 'Композиция', exact: true })
  await expect(open).toHaveCount(0)
  await composition.getByRole('button', { name: 'Сетка графиков', exact: true }).click()
  await expect(open).toBeVisible()
  const actionBounds = (await open.boundingBox())!
  const toggleBounds = (await composition.boundingBox())!
  expect(actionBounds.x).toBeCloseTo(toggleBounds.x, 0)
  expect(actionBounds.width).toBeCloseTo(toggleBounds.width, 0)
  await composition.getByRole('button', { name: 'Один график', exact: true }).click()
  await expect(open).toHaveCount(0)
  await composition.getByRole('button', { name: 'Сетка графиков', exact: true }).click()
  await open.click()
  const chartType = dialog.getByRole('combobox', { name: 'Тип графиков', exact: true })
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveCSS('font-size', '18px')
  await expect(chartType).toHaveCSS('height', '36px')
  await expect(chartType).toHaveCSS('font-weight', '400')
  await expect(chartType.locator('..')).toHaveCSS('row-gap', '7px')
  const desktop = page.viewportSize()!
  await page.setViewportSize({ width: 390, height: 660 })
  expect(await dialog.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(390)
  await expect(dialog.getByRole('button', { name: 'Создать сетку', exact: true })).toBeInViewport()
  const matrixHelp = dialog.getByRole('button', { name: 'Показать пример · Матрица' })
  await matrixHelp.press('Enter')
  const matrixExample = dialog.getByRole('region', { name: 'Пример · Матрица' })
  await expect(matrixExample.getByRole('table')).toContainText('Возраст')
  await matrixExample.getByRole('button', { name: 'Далее' }).click()
  await expect(matrixExample.getByRole('heading', { name: 'Какой тип графика выбрать' })).toBeVisible()
  await expect(matrixExample.locator('dd')).toHaveText('Butterfly')
  await matrixExample.getByRole('button', { name: 'Далее' }).click()
  await expect(matrixExample.locator('dl')).toContainText('Колонки матрицы')
  await matrixExample.getByRole('button', { name: 'Далее' }).click()
  await matrixExample.getByRole('button', { name: 'Индия · 2050' }).click()
  const splitTable = matrixExample.getByRole('table')
  await expect(splitTable.locator('tbody tr')).toHaveCount(12)
  await expect(splitTable.locator('tr[data-matches]')).toHaveCount(3)
  await expect(splitTable.locator('tr[data-matches]').first()).toContainText('Индия2050')
  await expect(splitTable.locator('th[data-used]')).toHaveText(['Возраст', 'Мужчины', 'Женщины'])
  await expect(splitTable.locator('td[data-example-mark]')).toHaveCount(6)
  if (process.env.GRID_EXAMPLE_SCREENSHOTS) await splitTable.screenshot({ path: testInfo.outputPath('split-matrix.png') })
  await matrixExample.getByRole('button', { name: 'Далее' }).click()
  await expect(matrixExample.locator('.chart-canvas-shell[data-render-status="settled"][data-chart-kind="butterfly"]')).toHaveCount(4)
  expect(await dialog.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(390)
  await expect(matrixExample.locator('.multiples-example-flight')).toHaveCount(0)
  if (process.env.GRID_EXAMPLE_SCREENSHOTS) await matrixExample.screenshot({ path: testInfo.outputPath('help-matrix.png') })
  await matrixExample.getByRole('button', { name: 'Назад' }).click()
  await expect(matrixExample.getByRole('button', { name: 'Индия · 2050' })).toHaveAttribute('aria-pressed', 'true')
  await matrixExample.getByRole('button', { name: 'К настройкам сетки' }).click()
  await expect(matrixExample).toHaveCount(0)
  await expect(matrixHelp).toBeFocused()
  await page.setViewportSize(desktop)
  if (process.env.GRID_EXAMPLE_SCREENSHOTS) await dialog.screenshot({ path: testInfo.outputPath('wizard.png') })
  for (const [mode, field, kind, chart] of [
    ['По показателям', 'Инфляция вырастет', 'bar', 'Столбцы'],
    ['По группам', 'Платформа', 'line', 'Линия'],
  ]) {
    const help = dialog.getByRole('button', { name: `Показать пример · ${mode}` })
    await help.click()
    const example = dialog.getByRole('region', { name: `Пример · ${mode}` })
    await expect(example.getByRole('table')).toContainText(field)
    await example.getByRole('button', { name: 'Тип графика', exact: true }).click()
    await expect(example.locator('dd')).toHaveText(chart)
    const [panel, values] = kind === 'bar' ? ['Инфляция вырастет', ['69', '74']] : ['Instagram', ['52', '62', '61']]
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await example.getByRole('button', { name: 'Разбиение', exact: true }).click()
    await example.getByRole('button', { name: panel, exact: true }).click()
    await expect(example.locator('td[data-example-mark]')).toHaveText(values)
    await example.getByRole('button', { name: 'Далее' }).click()
    const flight = example.locator('.multiples-example-flight')
    await expect(flight.locator(':scope > span')).toHaveText(values)
    await expect.poll(() => flight.evaluate((layer) => layer.getAnimations({ subtree: true }).length)).toBe(values.length)
    const selectedChart = example.locator('[data-example-selected]')
    await expect.poll(() => selectedChart.evaluate((chart, markKind) => {
      const effects = chart.getAnimations({ subtree: true }).flatMap((animation) =>
        animation.effect instanceof KeyframeEffect ? [animation.effect] : [],
      )
      const frames = effects.flatMap((effect) => effect.getKeyframes())
      return {
        grows: frames.some((frame) => frame.clipPath?.includes('100%')),
        connects: frames.some((frame) => parseFloat(String(frame.strokeDashoffset)) > 0),
        arrivingPoints: markKind === 'line'
          ? effects.filter((effect) => effect.target?.getAttribute('fill') === '#08796f').length
          : 0,
      }
    }, kind)).toEqual(kind === 'bar'
      ? { grows: true, connects: false, arrivingPoints: 0 }
      : { grows: false, connects: true, arrivingPoints: 3 })
    if (process.env.GRID_EXAMPLE_SCREENSHOTS) {
      await selectedChart.evaluate((chart) => chart.getAnimations({ subtree: true }).forEach((animation) => {
        animation.pause()
        animation.currentTime = 650
      }))
      await selectedChart.screenshot({ path: testInfo.outputPath(`drawing-${kind}.png`) })
      await selectedChart.evaluate((chart) => chart.getAnimations({ subtree: true }).forEach((animation) => animation.play()))
    }
    await expect(flight).toHaveCount(0)
    await expect(example.locator('[data-example-selected]')).toContainText(panel)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(example.locator(`.chart-canvas-shell[data-render-status="settled"][data-chart-kind="${kind}"]`)).toHaveCount(2)
    if (process.env.GRID_EXAMPLE_SCREENSHOTS) await example.screenshot({ path: testInfo.outputPath(`help-${kind}.png`) })
    await example.getByRole('button', { name: 'К настройкам сетки' }).click()
  }
  await expect(dialog.getByRole('radio', { name: /По показателям/ })).toBeChecked()
  await dialog.getByLabel('Ось X').selectOption('Возраст')
  await expect(dialog.getByRole('status')).toContainText('графиков 2')
  await dialog.getByRole('button', { name: 'Создать сетку', exact: true }).click()
  await expect(panels).toHaveCount(2)
  await expect(titles).toHaveText(['Мужчины', 'Женщины'])
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect(panels).toHaveCount(0)
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await expect(panels).toHaveCount(2)

  await open.click()
  await dialog.getByRole('radio', { name: /По группам/ }).check()
  await dialog.getByLabel('Столбец групп').selectOption('Страна')
  await dialog.getByLabel('Ось X').selectOption('Возраст')
  await dialog.getByRole('button', { name: 'Заменить сетку' }).click()
  await expect(panels).toHaveCount(2)
  await expect(titles).toHaveText(['Китай', 'Индия'])

  await open.click()
  await dialog.getByRole('radio', { name: /Матрица/ }).check()
  await dialog.getByLabel('Ряды матрицы').selectOption('Страна')
  await dialog.getByLabel('Колонки матрицы').selectOption('Период')
  await dialog.getByLabel('Тип графиков').selectOption('butterfly')
  await dialog.getByLabel('Категории').selectOption('Возраст')
  await dialog.getByLabel('Показатель слева').selectOption('Мужчины')
  await dialog.getByLabel('Показатель справа').selectOption('Женщины')
  await expect(dialog.getByRole('status')).toContainText('2 × 2 · графиков 3')
  await dialog.getByRole('button', { name: 'Заменить сетку' }).click()
  await expect(panels).toHaveCount(3)
  await expect(page.locator('.multiples-cell')).toHaveCount(4)
  await expect(titles).toHaveText(['Китай · Сейчас', 'Китай · Будущее', 'Индия · Сейчас'])
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  await expect(page.getByRole('tab', { name: 'Общие шкалы' })).toBeVisible()
})
