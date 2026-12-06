import { expect, test } from '@playwright/test'

async function openGroup(group: ReturnType<import('@playwright/test').Page['locator']>) {
  if (!(await group.evaluate((element) => element.hasAttribute('open')))) await group.locator(':scope > summary').click()
}

test('number format edits conversion inline and resets without closing the section', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({
    name: 'values.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Категория,Значение\nСевер,1500\nЮг,0\nВосток,2500'),
  })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Столбцы', exact: true }).click()
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  await page.getByRole('tab', { name: 'Оси и шкалы', exact: true }).click()

  const group = page.locator('.number-format-settings')
  const reset = group.getByRole('button', { name: 'Сбросить формат чисел' })
  await expect(reset).toBeHidden()
  await openGroup(group)
  const separators = group.getByRole('combobox', { name: 'Разделители' })
  const decimals = group.getByRole('combobox', { name: 'Знаков после запятой' })
  const grouping = group.getByRole('checkbox', { name: 'Разделять группы разрядов' })
  const zero = group.getByRole('textbox', { name: 'Подпись для нуля' })
  const operation = group.getByRole('combobox', { name: 'Преобразование чисел' })
  const factor = group.getByRole('spinbutton', { name: 'Коэффициент' })
  await expect(factor).toBeDisabled()
  await operation.selectOption('divide')
  await factor.fill('1000')
  await group.screenshot({ path: '/tmp/viiiz-number-format.png' })
  await separators.selectOption('en-US')
  await decimals.selectOption('2')
  await grouping.press('Space')
  await zero.fill('—')
  await operation.selectOption('multiply')
  await expect(factor).toHaveValue('1000')
  await reset.press('Enter')
  await expect(separators).toHaveValue('ru-RU')
  await expect(decimals).toHaveValue('auto')
  await expect(grouping).toBeChecked()
  await expect(zero).toHaveValue('')
  await expect(operation).toHaveValue('none')
  await expect(factor).toHaveValue('1')
  await expect(factor).toBeDisabled()
})

for (const [vertical, horizontal] of [
  ['Столбцы', 'Линейчатая'],
  ['Столбцы с накоплением', 'Линейчатая с накоплением'],
  ['Нормированные столбцы', 'Нормированная линейчатая'],
] as const) {
  test(`${horizontal} follows the same settings order as ${vertical}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/editor')
    await page.locator('.upload-card input').setInputFiles({
      name: 'regions.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Категория,А,Б\nСевер,21,34\nЮг,16,52\nВосток,19,27'),
    })
    await page.getByRole('button', { name: /Выбрать график/ }).click()

    for (const name of [vertical, horizontal]) {
      const isHorizontal = name === horizontal
      await page.getByRole('button', { name, exact: true }).click()
      const secondMeasure = page.getByRole('checkbox', { name: 'Б', exact: true })
      if (!(await secondMeasure.isChecked())) await secondMeasure.press('Space')
      await page.getByRole('button', { name: 'Настроить оформление' }).click()
      await page.getByRole('tab', { name, exact: true }).click()

      const order = await page.locator('.settings-panel .visual-settings > details > summary').evaluateAll((summaries) => summaries
        .map((summary) => ({ name: summary.textContent?.trim(), top: summary.getBoundingClientRect().top }))
        .sort((a, b) => a.top - b.top).map(({ name }) => name))
      expect(order).toEqual(['Цвета', 'Для всех столбцов', 'Ряды данных', 'Легенда', 'Подписи значений'])

      const colors = page.locator('.palette-settings')
      await openGroup(colors)
      await expect(colors.getByRole('button', { name: 'Настроить цвет ряда Б', exact: true })).toBeVisible()
      const layout = page.locator('.bar-settings')
      await openGroup(layout)
      await layout.getByRole('combobox', { name: 'Сортировка категорий' }).selectOption('value-desc')
      await expect(layout.getByRole('combobox', { name: 'Основа сортировки' })).toBeVisible()
      await expect(layout.getByRole('spinbutton', { name: vertical === 'Столбцы' ? 'Ширина группы, %' : isHorizontal ? 'Толщина полос, %' : 'Ширина столбцов, %' })).toBeVisible()
      await expect(layout.getByRole('group', { name: 'Заливка и рамка', exact: true })).toBeVisible()
      const gap = layout.getByRole('spinbutton', { name: 'Промежуток внутри группы, %' })
      await expect(gap).toHaveCount(vertical === 'Столбцы' ? 1 : 0)
      if (vertical === 'Столбцы') {
        await gap.fill('-20')
        await gap.press('Tab')
        await expect(gap).toHaveValue('0')
      }

      const labels = page.locator('.value-label-settings')
      await openGroup(labels)
      const totals = labels.getByRole('checkbox', { name: 'Показывать суммы столбцов' })
      if (vertical === 'Столбцы с накоплением') {
        if (!(await totals.isChecked())) await totals.press('Space')
        await expect(page.locator('.chart-canvas-shell svg text').filter({ hasText: /^55$/ })).toBeVisible()
      } else {
        await expect(totals).toHaveCount(0)
        await expect(labels.getByRole('checkbox', { name: vertical === 'Столбцы' ? 'Показывать подписи значений' : 'Показывать значения сегментов' })).toBeVisible()
      }
      const showLabels = labels.getByRole('checkbox', { name: /Показывать (подписи значений|значения сегментов)/ })
      if (!(await showLabels.isChecked())) await showLabels.press('Space')
      const automatic = labels.getByRole('checkbox', { name: 'Автоматически помещать подпись внутрь' })
      if (vertical === 'Столбцы') {
        await expect(automatic).toBeVisible()
        if (!(await automatic.isChecked())) await automatic.press('Space')
        await expect(labels.locator('.bar-value-label-placement')).toHaveCSS('row-gap', '14px')
        await expect(labels.getByRole('combobox', { name: 'Положение снаружи' })).toHaveCount(0)
        await automatic.press('Space')
      } else {
        await expect(automatic).toHaveCount(0)
      }
      const positions = await labels.getByRole('combobox', { name: 'Положение подписей' }).locator('option').evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value))
      expect(positions).toEqual(vertical === 'Столбцы' ? ['auto', 'top', 'inside-top', 'inside-center', 'inside-bottom'] : ['inside-top', 'inside-center', 'inside-bottom'])

      await page.getByRole('tab', { name: 'Оси и шкалы' }).click()
      const axes = page.locator('.axis-layout-settings')
      await openGroup(axes)
      const categories = axes.getByRole('region', { name: isHorizontal ? 'Вертикальная ось категорий' : 'Ось X' })
      const values = axes.getByRole('region', { name: isHorizontal ? 'Горизонтальная ось значений' : 'Ось Y' })
      await expect(categories.getByRole('combobox', { name: isHorizontal ? 'Положение вертикальной оси категорий' : 'Положение оси X' })).toBeVisible()
      await expect(values.getByRole('combobox', { name: isHorizontal ? 'Положение горизонтальной оси значений' : 'Положение оси Y' })).toBeVisible()
      await expect(categories.getByRole('checkbox', { name: 'Категории и даты сверху вниз' })).toHaveCount(isHorizontal ? 1 : 0)
      await expect(categories.getByRole('combobox', { name: 'Поворот, °', exact: true })).toBeVisible()
      await expect(categories.getByLabel('Длинный текст', { exact: true })).toBeVisible()
      await expect(page.locator('.axis-scale-settings').getByLabel('Длинный текст', { exact: true })).toHaveCount(0)
      if (!isHorizontal) await page.getByRole('navigation', { name: 'Этапы создания графика' }).getByRole('button', { name: /Тип графика/ }).click()
    }
  })
}

for (const chartName of ['Ступенчатая линия', 'Индекс к дате', 'Линия + среднее', 'Точки + среднее', 'Наклонный график']) {
  test(`${chartName} exposes its own settings in the chart editor`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/editor')
    await page.locator('.upload-card input').setInputFiles({
      name: 'dates.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Дата,Ряд\n2024-01-01,10\n2024-02-01,16\n2024-03-01,12\n2024-04-01,21'),
    })
    await page.getByRole('button', { name: /Выбрать график/ }).click()
    await page.getByRole('button', { name: chartName, exact: true }).click()
    if (chartName === 'Индекс к дате') {
      const base = page.getByRole('combobox', { name: 'Дата / период', exact: true })
      const line = page.locator('.chart-canvas-shell svg path[stroke-width="3"][fill="none"]').first()
      await expect(line).toBeVisible()
      const previous = await line.getAttribute('d')
      await base.selectOption({ label: '01.02.2024' })
      await expect(base.locator('option:checked')).toHaveText('01.02.2024')
      await expect(line).not.toHaveAttribute('d', previous!)
    }
    await page.getByRole('button', { name: 'Настроить оформление' }).click()
    const canvas = page.locator('.chart-canvas-shell')
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')

    if (chartName === 'Индекс к дате') {
      await expect(page.getByRole('combobox', { name: /Базовая дата|Дата \/ период/ })).toHaveCount(0)
    } else if (chartName === 'Ступенчатая линия') {
      const transition = page.locator('.step-transition-settings')
      await expect(transition.locator(':scope > summary')).toHaveText('Переход ступени')
      await openGroup(transition)
      const line = canvas.locator('svg path[stroke-width="3"][fill="none"]').first()
      const previous = await line.getAttribute('d')
      await transition.getByRole('combobox', { name: 'Переход между значениями' }).selectOption('start')
      await expect(line).not.toHaveAttribute('d', previous!)
    } else if (chartName === 'Наклонный график') {
      await expect(page.locator('.line-variant-settings')).toHaveCount(0)
    } else {
      const calculation = page.locator('.moving-average-calculation-settings')
      await openGroup(calculation)
      const period = calculation.getByRole('spinbutton', { name: 'Период сглаживания' })
      await period.fill('2')
      await period.press('Tab')
      await expect(calculation.getByRole('spinbutton', { name: 'Минимум значений в окне' })).toHaveValue('2')
      const source = page.locator('.moving-average-source-settings')
      await openGroup(source)
      const opacity = source.getByRole('spinbutton', { name: 'Непрозрачность исходных данных, %' })
      await opacity.fill('53')
      await opacity.press('Tab')
      await expect(canvas.locator('svg [opacity="0.53"], svg [stroke-opacity="0.53"], svg [fill-opacity="0.53"]')).not.toHaveCount(0)
      await openGroup(calculation)
      await expect(period).toHaveValue('2')
      await page.getByRole('tab', { name: 'Оси и шкалы' }).click()
      const numberFormat = page.locator('.number-format-settings')
      await openGroup(numberFormat)
      await expect(numberFormat.getByRole('checkbox', { name: 'Показывать день года как дату' })).toBeVisible()
      await page.getByRole('tab', { name: chartName, exact: true }).click()
    }
    const appearance = page.locator('.line-appearance-settings')
    await openGroup(appearance)
    const row = appearance.getByRole('button', { name: 'Ряд', exact: true })
    const width = appearance.locator('[data-series-name="Ряд"]').getByRole('spinbutton', { name: 'Толщина линии, px' })
    await expect(row.locator('.series-row-chevron')).toBeVisible()
    await expect(row).toHaveAttribute('aria-expanded', 'false')
    await expect(width).toBeHidden()
    await row.click()
    await expect(row).toHaveAttribute('aria-expanded', 'true')
    await width.fill('6')
    await row.press('Space')
    await expect(width).toBeHidden()
    await row.press('Space')
    await expect(width).toHaveValue('6')
  })
}

for (const chartName of ['Ступенчатая линия', 'Индекс к дате', 'Сравнение по годам', 'Динамика рейтинга']) {
  test(`${chartName} opens appearance below each series and keeps point labels separate`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/editor')
    await page.locator('.upload-card input').setInputFiles({
      name: 'periods.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Дата,А,Б\n2023-01-01,10,18\n2023-02-01,16,12\n2024-01-01,12,25\n2024-02-01,21,13'),
    })
    await page.getByRole('button', { name: /Выбрать график/ }).click()
    await page.getByRole('button', { name: chartName, exact: true }).click()
    const seasonal = chartName === 'Сравнение по годам'
    if (!seasonal) {
      const secondMeasure = page.getByRole('checkbox', { name: 'Б', exact: true })
      if (!(await secondMeasure.isChecked())) await secondMeasure.press('Space')
    }
    await page.getByRole('button', { name: 'Настроить оформление' }).click()
    const appearance = page.locator('.line-appearance-settings')
    await expect(appearance).toHaveCount(1)
    await openGroup(appearance)
    await expect(page.getByRole('combobox', { name: 'Ряд', exact: true, includeHidden: true })).toHaveCount(0)
    const [first, second] = seasonal ? ['2023', '2024'] : ['А', 'Б']
    const firstRow = appearance.getByRole('button', { name: first, exact: true })
    await firstRow.click()
    const width = appearance.getByRole('spinbutton', { name: 'Толщина линии, px' })
    await width.fill('6')
    await appearance.getByRole('button', { name: second, exact: true }).click()
    await expect(firstRow).toHaveAttribute('aria-expanded', 'false')
    await expect(width).toHaveValue('3')
    await firstRow.click()
    await expect(width).toHaveValue('6')

    if (seasonal) {
      await appearance.getByRole('button', { name: 'Переместить 2023 ниже' }).click()
      const colors = page.locator('.palette-settings')
      await openGroup(colors)
      await expect(colors.getByRole('checkbox', { name: '2023', exact: true })).not.toBeChecked()
      await expect(colors.getByRole('checkbox', { name: '2024', exact: true })).toBeChecked()
      await openGroup(page.locator('.legend-settings'))
      await page.getByRole('tab', { name: 'Обычная', exact: true }).click()
      await expect(page.locator('.legend-settings').getByRole('checkbox', { name: 'Остальные', exact: true })).toBeVisible()
    }

    const labels = page.locator('.value-label-settings')
    await openGroup(labels)
    const toggle = labels.getByRole('checkbox', { name: chartName === 'Динамика рейтинга' ? 'Показывать места у точек' : 'Показывать подписи значений', exact: true })
    if (!(await toggle.isChecked())) await toggle.press('Space')
    await labels.locator('details > summary').filter({ hasText: new RegExp(`^${first}$`) }).click()
    await labels.getByRole('combobox', { name: `Подписи ряда ${first}` }).selectOption('ends')
    await expect(appearance.getByRole('combobox', { name: `Подписи ряда ${first}`, includeHidden: true })).toHaveCount(0)
    await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  })
}

for (const chartName of ['Линия', 'Сглаженная линия', 'Область', 'Области с накоплением', 'Нормированные области']) for (const columns of ['Месяц,А\nЯнварь,10\nФевраль,20', 'Месяц,А,Б\nЯнварь,10,15\nФевраль,20,5']) {
  test(`${chartName} keeps colors and appearance in the same locations for ${columns.includes(',Б') ? 'multiple' : 'one'} series`, async ({ page }) => {
    await page.goto('/editor')
    await page.locator('.upload-card input').setInputFiles({ name: 'series.csv', mimeType: 'text/csv', buffer: Buffer.from(columns) })
    await page.getByRole('button', { name: /Выбрать график/ }).click()
    await page.getByRole('button', { name: chartName, exact: true }).click()
    if (columns.includes(',Б')) await page.getByRole('checkbox', { name: 'Б', exact: true }).press('Space')
    await page.getByRole('button', { name: 'Настроить оформление' }).click()
    await expect(page.locator('summary').filter({ hasText: /^Основное$/ })).toHaveCount(0)
    const colors = page.locator('.palette-settings')
    await expect(colors.locator('summary')).toHaveText('Цвета')
    await openGroup(colors)
    await expect(colors.locator('.series-color-overview button')).toHaveCount(columns.includes(',Б') ? 2 : 1)
    const appearance = page.locator('.line-appearance-settings')
    await expect(appearance).not.toHaveAttribute('open', '')
    await openGroup(appearance)
    await expect(appearance.locator('.ordered-series-list .hero-color-control:visible')).toHaveCount(0)
    const first = appearance.getByRole('button', { name: 'А', exact: true })
    const firstRow = appearance.locator('[data-series-name="А"]')
    const width = firstRow.getByRole('spinbutton', { name: 'Толщина линии, px', exact: true })
    await expect(first.locator('.series-row-chevron')).toBeVisible()
    await expect(first).toHaveAttribute('aria-expanded', 'false')
    await expect(width).toBeHidden()
    await first.click()
    await expect(first).toHaveAttribute('aria-expanded', 'true')
    await expect(width).toBeVisible()
    await expect(firstRow.locator('.series-row-details')).toHaveCSS('transition-property', 'grid-template-rows')
    await expect(firstRow.locator('[data-settings-search-open]')).toHaveCSS('display', 'none')
    if (columns.includes(',Б')) {
      await expect(appearance.getByRole('combobox', { name: 'Ряд', exact: true })).toHaveCount(0)
      const second = appearance.getByRole('button', { name: 'Б', exact: true })
      await appearance.getByRole('spinbutton', { name: 'Толщина линии, px', exact: true }).fill('6')
      await second.click()
      await expect(first).toHaveAttribute('aria-expanded', 'false')
      await expect(second).toHaveAttribute('aria-expanded', 'true')
      await expect(appearance.getByRole('spinbutton', { name: 'Толщина линии, px', exact: true })).toHaveValue('3')
      await second.click()
      await expect(second).toHaveAttribute('aria-expanded', 'false')
      await first.click()
      await expect(appearance.getByRole('spinbutton', { name: 'Толщина линии, px', exact: true })).toHaveValue('6')
      await first.press('Space')
      await expect(first).toHaveAttribute('aria-expanded', 'false')
      const search = page.getByRole('searchbox', { name: 'Поиск по настройкам' })
      await search.fill('Толщина линии, px')
      await page.locator('[data-search-result]').filter({ hasText: 'Толщина линии, px' }).filter({ hasText: / › А$/ }).click()
      await expect(firstRow.getByRole('spinbutton', { name: 'Толщина линии, px', exact: true })).toBeFocused()
    } else {
      await expect(appearance.getByRole('button', { name: /^Переместить / })).toHaveCount(0)
      await width.fill('6')
      await first.press('Space')
      await expect(width).toBeHidden()
      await first.press('Space')
      await expect(width).toHaveValue('6')
    }
    await expect(appearance.getByRole('spinbutton', { name: 'Толщина линии, px', exact: true })).toBeVisible()
    await appearance.getByRole('checkbox', { name: 'Показывать маркеры', exact: true }).press('Space')
    await expect(appearance.getByRole('group', { name: 'Форма', exact: true })).toBeVisible()
  })
}

test('bubble separates color and size settings and groups their independent legends', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'bubbles.csv', mimeType: 'text/csv', buffer: Buffer.from('X,Значение,Объём,Группа\n1,10,30,Север\n2,20,40,Юг\n3,15,25,Юг') })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Пузырьковая диаграмма', exact: true }).click()
  await page.getByRole('combobox', { name: 'Размер точек', exact: true }).selectOption('Объём')
  await expect(page.getByText('Цвет по категориям', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Настроить оформление' }).click()

  const colors = page.locator('.palette-settings')
  await openGroup(colors)
  const colorMode = colors.getByRole('combobox', { name: 'Способ окраски', exact: true })
  const colorField = colors.getByRole('combobox', { name: 'Категория цвета', exact: true })
  await expect(colorMode).toHaveValue('')
  await expect(colorField).toHaveCount(0)
  await colorMode.selectOption('categories')
  await expect(colorField).toHaveValue('Группа')
  await colorMode.selectOption('')
  await expect(colorField).toHaveCount(0)
  await colorMode.selectOption('categories')

  const size = page.locator('.bubble-size-settings')
  await openGroup(size)
  await expect(size.getByRole('combobox')).toHaveCount(0)
  await expect(size).toContainText('Размер по колонке «Объём».')
  await size.getByRole('spinbutton', { name: 'Минимум, px' }).fill('10')
  await size.getByRole('spinbutton', { name: 'Максимум, px' }).fill('45')
  const points = page.locator('.series-settings')
  await openGroup(points)
  await points.getByRole('button', { name: 'Север', exact: true }).click()
  await expect(points.getByRole('group', { name: 'Форма', exact: true })).toBeVisible()
  const canvas = page.locator('.chart-canvas-shell')
  const sizeSymbols = () => canvas.locator('svg').evaluate((svg) => {
    const title = [...svg.querySelectorAll('text')].find((node) => node.textContent === 'Размер')
    if (!title) return []
    const stroke = getComputedStyle(title).fill
    return [...svg.querySelectorAll<SVGGraphicsElement>('path,circle,rect,polygon')].flatMap((path) => {
      const style = getComputedStyle(path), box = path.getBBox()
      return style.stroke === stroke && (style.fill === 'none' || Number(style.fillOpacity) === 0) && box.width > 4 && Math.abs(box.width - box.height) < 1
        ? [path.localName === 'circle' || /[aAcC]/.test(path.getAttribute('d') ?? '') ? 'curved' : 'straight'] : []
    })
  })
  await expect.poll(sizeSymbols).toEqual(['curved', 'curved'])
  await points.getByRole('button', { name: 'Юг', exact: true }).click()
  await points.getByRole('radio', { name: 'Квадрат', exact: true }).check()
  await expect.poll(sizeSymbols).toEqual(['straight', 'straight'])
  await openGroup(colors)
  await expect(colorMode).toHaveValue('categories')
  await expect(colorField).toHaveValue('Группа')
  await expect(page.locator('.series-settings').getByRole('combobox', { name: 'Категория цвета', includeHidden: true })).toHaveCount(0)

  const legend = page.locator('.legend-settings')
  await openGroup(legend)
  const colorLegend = legend.locator('.bubble-color-legend-settings')
  const sizeLegend = legend.locator('.bubble-size-legend-settings')
  await openGroup(colorLegend)
  await openGroup(sizeLegend)
  const colorToggle = colorLegend.getByRole('checkbox', { name: 'Показывать легенду цвета' })
  const sizeToggle = sizeLegend.getByRole('checkbox', { name: 'Показывать легенду размеров' })
  await expect(colorToggle).toBeChecked()
  await sizeToggle.press('Space')
  await expect(colorToggle).toBeChecked()
  await expect(sizeToggle).not.toBeChecked()
  await colorToggle.press('Space')
  await sizeToggle.press('Space')
  await expect(colorToggle).not.toBeChecked()
  await expect(sizeToggle).toBeChecked()
  await sizeLegend.getByRole('combobox', { name: 'Положение' }).selectOption('bottom-right')
  await expect(page.locator('.scatter-comparison-settings > summary')).toHaveText('Линии сравнения и квадранты')
  await expect(page.locator('.value-label-settings > summary')).toHaveText('Подписи значений')
})

for (const kind of ['scatter', 'bubble', 'connected-scatter'] as const) {
  test(`${kind} always exposes point appearance in both the menu and the selected-series inspector`, async ({ page }) => {
    await page.goto('/editor')
    await page.locator('.upload-card input').setInputFiles({ name: 'points.csv', mimeType: 'text/csv', buffer: Buffer.from('X,А,Б\n1,10,15\n2,20,5\n3,15,25') })
    await page.getByRole('button', { name: /Выбрать график/ }).click()
    const name = { scatter: 'Точечный', bubble: 'Пузырьковая диаграмма', 'connected-scatter': 'Соединённая диаграмма рассеивания' }[kind]
    await page.getByRole('button', { name, exact: true }).click()
    await page.getByRole('checkbox', { name: 'Б', exact: true }).press('Space')
    await page.getByRole('button', { name: 'Настроить оформление' }).click()
    const canvas = page.locator('.chart-canvas-shell')
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    const points = page.locator('.series-settings')
    await openGroup(points)
    await expect(points.locator(':scope > summary')).toHaveText(kind === 'connected-scatter' ? 'Линия и маркеры' : 'Точки')
    await expect(points.getByRole('checkbox', { name: /Показывать маркеры/ })).toHaveCount(0)
    const firstRow = points.getByRole('button', { name: 'А', exact: true })
    const secondRow = points.getByRole('button', { name: 'Б', exact: true })
    await expect(points.getByRole('combobox', { name: 'Ряд', exact: true, includeHidden: true })).toHaveCount(0)
    await expect(firstRow).toHaveAttribute('aria-expanded', 'false')
    await firstRow.click()
    const shape = points.locator('[data-series-name="А"]').getByRole('group', { name: 'Форма', exact: true })
    await expect(shape).toBeVisible()
    await shape.getByRole('radio', { name: 'Ромб' }).check()
    await expect(points.getByRole('spinbutton', { name: 'Толщина рамки, px', exact: true })).toBeVisible()
    const markerSize = points.getByRole('spinbutton', { name: 'Размер, px', exact: true })
    if (kind === 'bubble') await expect(markerSize).toHaveCount(0)
    else await markerSize.fill('18')
    await secondRow.click()
    await expect(firstRow).toHaveAttribute('aria-expanded', 'false')
    await expect(points.locator('[data-series-name="Б"]').getByRole('group', { name: 'Форма', exact: true }).getByRole('radio', { name: 'Круг', exact: true })).toBeChecked()
    await firstRow.click()
    await expect(shape.getByRole('radio', { name: 'Ромб' })).toBeChecked()
    const colors = page.locator('.palette-settings')
    const row = points.locator('[data-series-name="А"]')
    const fill = row.getByRole('combobox', { name: 'Заливка', exact: true })
    const border = row.getByRole('combobox', { name: 'Обводка', exact: true })
    await expect(fill).toHaveValue('series')
    await expect(border).toHaveValue('series')
    if (kind === 'scatter') {
      const choose = async (trigger: ReturnType<typeof page.getByRole>, hex: string) => {
        await trigger.click()
        await page.getByRole('button', { name: `Цвет ${hex}`, exact: true }).click()
        await page.keyboard.press('Escape')
      }
      const expectPointColors = (fill: string, stroke: string) => expect.poll(() => canvas.locator('svg path').evaluateAll((paths, [fill, stroke]) => paths.some((path) => {
        const style = getComputedStyle(path)
        return style.fill === fill && style.stroke === stroke
      }), [fill, stroke])).toBe(true)
      const seriesColor = colors.getByRole('button', { name: 'Настроить цвет ряда А', exact: true })
      const setSeriesColor = async (hex: string) => {
        await seriesColor.click()
        await row.getByRole('combobox', { name: 'Источник цвета', exact: true }).selectOption('custom')
        await choose(row.getByRole('button', { name: 'Свой цвет ряда', exact: true }), hex)
      }
      await openGroup(colors)
      await expect(points).toHaveJSProperty('open', false)
      await setSeriesColor('#36a476')
      await expectPointColors('rgb(54, 164, 118)', 'rgb(54, 164, 118)')
      await openGroup(points)
      await expect(colors).toHaveJSProperty('open', false)
      await fill.selectOption('custom')
      await choose(row.getByRole('button', { name: 'Цвет заливки', exact: true }), '#db5a5a')
      await border.selectOption('custom')
      await choose(row.getByRole('button', { name: 'Цвет обводки', exact: true }), '#1923e3')
      await openGroup(colors)
      await expect(points).toHaveJSProperty('open', false)
      await setSeriesColor('#e4a52c')
      await expectPointColors('rgb(219, 90, 90)', 'rgb(25, 35, 227)')
      await openGroup(points)
      await expect(colors).toHaveJSProperty('open', false)
      await fill.selectOption('series')
      await expectPointColors('rgb(228, 165, 44)', 'rgb(25, 35, 227)')
      await border.selectOption('series')
      await expectPointColors('rgb(228, 165, 44)', 'rgb(228, 165, 44)')
    }
    await openGroup(colors)
    await expect(colors.locator(':scope > summary')).toHaveText('Цвета и палитра')
    const colorField = colors.getByRole('combobox', { name: 'Категория цвета' })
    await expect(colors.getByRole('combobox', { name: 'Способ окраски' })).toHaveValue('')
    await expect(colorField).toHaveCount(0)
    await expect(points.getByRole('combobox', { name: 'Категория цвета', includeHidden: true })).toHaveCount(0)
    await expect(page.locator('.value-label-settings > summary')).toBeVisible()
    const trend = page.locator('.scatter-trend-settings')
    await openGroup(trend)
    await trend.getByText('Б', { exact: true }).click()
    await expect(trend.getByRole('checkbox', { name: 'Тренд ряда' })).toBeVisible()
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    await page.screenshot({ path: `/tmp/viiiz-${kind}-point-settings.png` })
    const point = await canvas.locator('svg path').evaluateAll((elements) => {
      const point = elements.find((element) => {
        const box = element.getBoundingClientRect(), fill = element.getAttribute('fill')
        return fill?.startsWith('#') && !['#fff', '#ffffff', '#202027', '#000000'].includes(fill) && box.width >= 4 && box.width <= 120 && box.height >= 4 && box.height <= 120
      })!
      const box = point.getBoundingClientRect()
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    })
    await page.mouse.click(point.x, point.y)
    const inspector = page.locator('.series-editor')
    await expect(inspector.getByRole('group', { name: 'Форма', exact: true })).toBeVisible()
    await expect(inspector.getByRole('checkbox', { name: /Показывать маркеры/ })).toHaveCount(0)
  })
}
