import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

for (const name of ['Диапазон между линиями', 'Ступенчатый диапазон', 'Линия с интервалом']) {
  test(`${name} groups line roles, labels and independent colors`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: name === 'Ступенчатый диапазон' ? 'reduce' : 'no-preference' })
    await page.goto('/editor')
    await page.locator('.upload-card input').setInputFiles({
      name: 'intervals.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Period,Main,Low,High,Other,OtherLow,OtherHigh\nA,27,13,46,41,36,51\nB,32,17,48,43,39,55\nC,34,19,52,47,42,58'),
    })
    await page.getByRole('button', { name: /Выбрать график/ }).click()
    await page.getByRole('button', { name, exact: true }).click()
    const confidence = name === 'Линия с интервалом'
    if (confidence) {
      const group = page.locator('.interval-data-group').first()
      await expect(group.locator(':scope > summary')).toHaveText('Main')
      expect(await group.getByRole('combobox').evaluateAll((inputs) => inputs.map((input) => input.parentElement?.firstChild?.textContent))).toEqual(['Основная линия', 'Верхняя граница', 'Нижняя граница'])
      await group.getByRole('combobox', { name: 'Основная линия' }).selectOption('Main')
      await group.getByRole('combobox', { name: 'Нижняя граница' }).selectOption('Low')
      await group.getByRole('combobox', { name: 'Верхняя граница' }).selectOption('High')
    } else {
      await page.getByRole('combobox', { name: 'Нижняя граница', exact: true }).selectOption('Low')
      await page.getByRole('combobox', { name: 'Верхняя граница', exact: true }).selectOption('High')
    }
    await page.getByRole('button', { name: 'Настроить оформление' }).click()
    const layout = page.locator('.interval-layout-settings')
    await layout.locator(':scope > summary').click()
    let lineWidth
    if (confidence) {
      const main = layout.locator('[data-series-name="0:main"]')
      const button = main.getByRole('button', { name: 'Main', exact: true })
      await expect(layout.locator(':scope > summary')).toHaveText('Линия и маркеры')
      await expect(button.locator('i')).toHaveCSS('border-radius', '50%')
      await expect(main.locator('.series-row-details')).toHaveCSS('--series-row-duration', '180ms')
      await button.press('Space')
      await expect(layout.getByRole('combobox', { name: /^(Основная линия|Нижняя граница|Верхняя граница)$/ })).toHaveCount(0)
      await expect(layout.getByRole('button', { name: 'Добавить группу' })).toHaveCount(0)
      await main.getByRole('checkbox', { name: 'Показывать линии границ' }).press('Space')
      expect(await layout.locator('[data-series-name]').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-series-name')))).toEqual(['0:main', '0:upper', '0:lower'])
      await expect(layout.locator('[data-series-name="0:lower"] button i')).toHaveCSS('border-radius', '50%')
      lineWidth = main.getByRole('spinbutton', { name: 'Толщина линии, px' })
    } else {
      const lower = layout.locator('[data-series-name="lower"]')
      const upper = layout.locator('[data-series-name="upper"]')
      const lowerButton = lower.getByRole('button', { name: /^Нижняя граница/ })
      const upperButton = upper.getByRole('button', { name: /^Верхняя граница/ })
      await expect(layout.locator(':scope > summary')).toHaveText('Линия и маркеры')
      expect(await layout.locator('[data-series-name]').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-series-name')))).toEqual(['upper', 'lower'])
      await expect(lowerButton).toContainText('Low')
      await expect(upperButton).toContainText('High')
      await expect(lowerButton.locator('i')).toHaveCSS('border-radius', '50%')
      await expect(lower.locator('.series-row-details')).toHaveCSS('transition-property', /grid-template-rows/)
      await expect(lower.locator('.series-row-details')).toHaveCSS('--series-row-duration', name === 'Диапазон между линиями' ? '180ms' : '0ms')
      await lowerButton.press('Space')
      await expect(lower.getByRole('combobox', { name: 'Нижняя граница', includeHidden: true })).toHaveCount(0)
      await expect(lower.getByRole('checkbox', { name: 'Показывать маркеры' })).toBeVisible()
      await upperButton.press('Space')
      await expect(lowerButton).toHaveAttribute('aria-expanded', 'false')
      await expect(upper.getByRole('combobox', { name: 'Верхняя граница', includeHidden: true })).toHaveCount(0)
      await expect(upper.getByRole('combobox', { name: 'Источник цвета', exact: true })).toBeVisible()
      await lowerButton.press('Space')
      await expect(upper.getByRole('spinbutton', { name: 'Толщина линии, px', includeHidden: true })).toBeHidden()
      await lower.getByRole('combobox', { name: 'Источник цвета', exact: true }).selectOption('custom')
      await lower.getByRole('button', { name: 'Свой цвет ряда', exact: true }).click()
      await page.getByRole('button', { name: 'Цвет #36a476', exact: true }).click()
      await page.keyboard.press('Escape')
      await expect(lowerButton.locator('i')).toHaveCSS('background-color', 'rgb(54, 164, 118)')
      lineWidth = lower.getByRole('spinbutton', { name: 'Толщина линии, px' })
    }
    await lineWidth.fill('5')
    await lineWidth.press('Tab')
    if (name === 'Ступенчатый диапазон') {
      await layout.getByRole('combobox', { name: 'Переход между значениями' }).selectOption('start')
    }

    const labels = page.locator('.value-label-settings')
    await labels.locator(':scope > summary').click()
    const bounds = labels.getByRole('checkbox', { name: 'Показывать значения границ' })
    const canvas = page.locator('.chart-canvas-shell[data-plot-kind="interval"]')
    if (confidence) {
      const main = labels.getByRole('checkbox', { name: 'Показывать значения основной линии' })
      if (await bounds.isChecked()) await bounds.press('Space')
      if (!(await main.isChecked())) await main.press('Space')
      await expect(canvas.locator('svg text').filter({ hasText: /^27$/ })).toBeVisible()
      await expect(canvas.locator('svg text').filter({ hasText: /^13$/ })).toHaveCount(0)
      await main.press('Space')
    }
    if (!(await bounds.isChecked())) await bounds.press('Space')
    await expect(canvas.locator('svg text').filter({ hasText: /^13$/ })).toBeVisible()
    if (confidence) await expect(canvas.locator('svg text').filter({ hasText: /^27$/ })).toHaveCount(0)

    const colors = page.locator('.palette-settings')
    await colors.locator(':scope > summary').click()
    const boundaryColors = colors.getByRole('button', { name: /^Настроить цвет ряда (High|Low)$/ })
    expect(await boundaryColors.evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')))).toEqual(['Настроить цвет ряда High', 'Настроить цвет ряда Low'])
    if (confidence) {
      await colors.getByRole('button', { name: 'Настроить цвет ряда Main', exact: true }).click()
      const editor = layout.locator('[data-series-name="0:main"]')
      await editor.getByRole('combobox', { name: 'Источник цвета' }).selectOption('custom')
      await editor.getByRole('button', { name: 'Свой цвет ряда', exact: true }).click()
      await page.getByRole('button', { name: 'Цвет #36a476', exact: true }).click()
      await page.keyboard.press('Escape')
      if (await colors.getAttribute('open') === null) await colors.locator(':scope > summary').click()
    } else {
      await expect(colors.getByRole('button', { name: 'Настроить цвет ряда Low', exact: true }).getByRole('img')).toHaveAttribute('aria-label', /^#36a476$/i)
    }
    await colors.getByRole('combobox', { name: 'Цвет заливки', exact: true }).selectOption('custom')
    await colors.getByRole('button', { name: 'Цвет заливки интервала', exact: true }).click()
    await page.getByRole('button', { name: 'Цвет #fdae61', exact: true }).click()
    await page.keyboard.press('Escape')
    await expect(canvas.locator('svg path[stroke="#36a476" i][stroke-width="5"]').first()).toBeVisible()
    await expect(canvas.locator('svg path[fill="#fdae61" i]').first()).toBeVisible()
    await expect(canvas).toHaveAttribute('data-render-status', 'settled')
    const layers = await canvas.locator('svg').evaluate((svg) => {
      const fills = [...svg.querySelectorAll('path[fill="#fdae61" i]')]
      const grid = [...svg.querySelectorAll('path[stroke="#d9d7df" i]')]
      const boundary = svg.querySelector('path[stroke="#36a476" i][stroke-width="5"]')!
      return {
        gridCount: grid.length,
        ordered: fills.every((fill) => grid.every((line) => Boolean(line.compareDocumentPosition(fill) & Node.DOCUMENT_POSITION_FOLLOWING))
          && Boolean(fill.compareDocumentPosition(boundary) & Node.DOCUMENT_POSITION_FOLLOWING)),
      }
    })
    expect(layers.gridCount).toBeGreaterThan(0)
    expect(layers.ordered).toBe(true)
    const legend = page.locator('.legend-settings')
    await legend.locator(':scope > summary').click()
    await legend.getByRole('tab', { name: 'Обычная' }).click()
    const expectLegendOrder = async () => {
      const names = legend.getByRole('checkbox', { name: /^(High|Low)$/ })
      await expect(names).toHaveCount(2)
      await expect(names.first()).toHaveAccessibleName('High')
      await expect(names.last()).toHaveAccessibleName('Low')
    }
    await expectLegendOrder()
    const upperLegend = canvas.locator('svg text').filter({ hasText: /^High$/ })
    const lowerLegend = canvas.locator('svg text').filter({ hasText: /^Low$/ })
    await expect(upperLegend).toBeVisible()
    await expect(lowerLegend).toBeVisible()
    expect((await upperLegend.boundingBox())!.x).toBeLessThan((await lowerLegend.boundingBox())!.x)
    if (confidence) {
      await page.getByRole('button', { name: 'Снять выделение', exact: true }).click()
      await expect(canvas).toHaveAttribute('data-render-status', 'settled')
      await page.locator('.export-menu > summary').click()
      const download = page.waitForEvent('download')
      await page.getByRole('button', { name: 'Скачать SVG' }).click()
      const svg = await readFile((await (await download).path())!, 'utf8')
      expect(svg).toMatch(/stroke="#36a476"/i)
      expect(svg).toMatch(/fill="#fdae61"/i)
      const lastGrid = svg.toLowerCase().lastIndexOf('stroke="#d9d7df"')
      expect(lastGrid).toBeGreaterThan(-1)
      expect(lastGrid).toBeLessThan(svg.toLowerCase().indexOf('fill="#fdae61"'))
      await legend.getByRole('tab', { name: 'Справа у рядов' }).click()
      await expectLegendOrder()
      const boundaryNames = legend.getByRole('checkbox', { name: 'Названия границ · Main', exact: true })
      await expect(boundaryNames).toBeChecked()
      await expect(canvas.locator('svg text').filter({ hasText: /^High$/ })).toBeVisible()
      await boundaryNames.press('Space')
      await expect(canvas.locator('svg text').filter({ hasText: /^High$/ })).toHaveCount(0)
      await labels.locator(':scope > summary').click()
      await expect(labels.getByRole('checkbox', { name: /^Названия границ/, includeHidden: true })).toHaveCount(0)
      await page.getByRole('navigation', { name: 'Этапы создания графика' }).getByRole('button', { name: /Тип графика/ }).click()
      const addGroup = page.getByRole('button', { name: 'Добавить группу' })
      await expect(addGroup).toHaveCSS('font-size', '11px')
      await addGroup.click()
      const groups = page.locator('.interval-data-group')
      await expect(groups).toHaveCount(2)
      const first = groups.first()
      const second = groups.nth(1)
      const firstSummary = first.locator(':scope > summary')
      const secondSummary = second.locator(':scope > summary')
      await expect(firstSummary).toHaveText('Main')
      await expect(secondSummary).toHaveText('Other')
      await expect(first.getByRole('combobox', { name: 'Основная линия', includeHidden: true })).toBeHidden()
      await expect(second.getByRole('combobox', { name: 'Основная линия' })).toHaveValue('Other')
      await firstSummary.press('Space')
      await first.getByRole('combobox', { name: 'Нижняя граница' }).selectOption('OtherLow')
      await expect(second.getByRole('combobox', { name: 'Нижняя граница', includeHidden: true })).toHaveValue('OtherLow')
      await first.getByRole('combobox', { name: 'Нижняя граница' }).selectOption('Low')
      await secondSummary.click()
      await second.getByRole('combobox', { name: 'Основная линия' }).selectOption('Main')
      await expect(secondSummary).toHaveText('Main')
      await expect(second.getByText(/Строки, где основная линия выходит за границы, пропускаются: 3/)).toBeVisible()
      const removeGroup = second.getByRole('button', { name: 'Удалить группу' })
      await expect(removeGroup).toHaveCSS('font-size', '11px')
      await removeGroup.click()
      await expect(groups).toHaveCount(1)
      await page.getByRole('button', { name: 'Настроить оформление' }).click()
      await layout.locator(':scope > summary').click()
      await expect(layout.locator('[data-series-name="0:lower"]')).toBeVisible()
    }
  })
}
