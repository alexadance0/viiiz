import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('type-specific editors keep rows independent, preserve scale assignments and export changes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 })
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'appearance.csv', mimeType: 'text/csv', buffer: Buffer.from('Месяц,Выручка,Маржа,План\nЯнварь,100,15,120\nФевраль,150,22,160\nМарт,80,18,100') })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Двойные оси', exact: true }).click()
  await page.getByRole('region', { name: 'Левая шкала', exact: true }).getByRole('checkbox', { name: 'План', exact: true }).press('Space')
  const rightMapping = page.getByRole('region', { name: 'Правая шкала', exact: true })
  const connection = rightMapping.getByRole('combobox', { name: 'Соединение точек', exact: true })
  const mappingOrder = await rightMapping.locator('.dual-axis-type-picker, .dual-axis-data-option, .chart-data-field').evaluateAll((nodes) => nodes.map((node) => node.classList[0]))
  expect(mappingOrder).toEqual(['dual-axis-type-picker', 'dual-axis-data-option', 'chart-data-field'])
  await connection.selectOption('step')
  const transition = rightMapping.getByRole('combobox', { name: 'Переход между значениями', exact: true })
  await transition.selectOption('start')
  await expect(transition).toHaveValue('start')
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  const left = page.getByRole('region', { name: 'Левая шкала · оформление', exact: true })
  const right = page.getByRole('region', { name: 'Правая шкала · оформление', exact: true })
  await expect(page.locator('.dual-axis-appearance .series-name-button[aria-pressed=true]')).toHaveCount(0)
  await expect(page.locator('.dual-axis-series-editor:visible')).toHaveCount(0)
  await page.locator('.settings-panel').screenshot({ path: '/tmp/viiiz-dual-compact-default.png' })
  const rowButton = right.getByRole('button', { name: 'Маржа', exact: true })
  await expect(rowButton.locator('.series-row-chevron')).toBeVisible()
  await expect(page.locator('.dual-axis-appearance > .bar-settings')).toHaveCSS('border-top-width', '1px')
  await expect(page.locator('.dual-axis-missing-settings')).toHaveCSS('border-top-width', '0px')
  const heights = await rowButton.evaluate(async (button) => {
    const field = button.closest('[data-series-name]')!.querySelector('input[type="number"]')!
    const measurements: number[] = []
    ;(button as HTMLButtonElement).click()
    for (let frame = 0; frame < 16; frame++) {
      await new Promise(requestAnimationFrame)
      measurements.push(field.getBoundingClientRect().height)
    }
    return measurements
  })
  expect(heights[0]).toBeGreaterThan(0)
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1)
  await expect(right.getByRole('spinbutton', { name: 'Толщина линии, px', exact: true })).toBeVisible()
  await expect(right.locator('[data-series-name="Маржа"] .dual-axis-series-editor')).toBeVisible()
  await expect(page.locator('.dual-axis-series-editor:visible')).toHaveCount(1)
  await right.getByRole('button', { name: 'Маржа', exact: true }).click()
  await expect(page.locator('.dual-axis-series-editor:visible')).toHaveCount(0)
  const barRow = left.getByRole('button', { name: 'Выручка', exact: true })
  const positions = await barRow.evaluate(async (button) => {
    const row = button.closest('[data-series-name]')!
    const next = row.nextElementSibling!
    const editor = row.querySelector('.dual-axis-series-editor')!
    const samples = [next.getBoundingClientRect().top - row.getBoundingClientRect().top]
    ;(button as HTMLButtonElement).click()
    for (let frame = 0; frame < 18; frame++) {
      await new Promise(requestAnimationFrame)
      samples.push(next.getBoundingClientRect().top - row.getBoundingClientRect().top)
    }
    return { samples, gap: editor.querySelector('label')!.getBoundingClientRect().top - button.getBoundingClientRect().bottom }
  })
  expect(positions.gap).toBeLessThan(16)
  expect(positions.samples.at(-1)!).toBeGreaterThan(positions.samples[0])
  expect(positions.samples.slice(1).every((top, index) => top >= positions.samples[index] - 1)).toBe(true)
  const layout = page.locator('.dual-axis-appearance > .bar-settings')
  await expect(layout.locator(':scope > summary')).toHaveText('Для всех столбцов')
  await expect(left.getByRole('spinbutton', { name: 'Ширина группы, %', includeHidden: true })).toHaveCount(0)
  await layout.locator(':scope > summary').click()
  await layout.getByRole('spinbutton', { name: 'Ширина группы, %', exact: true }).fill('60')
  await layout.getByRole('spinbutton', { name: 'Ширина группы, %', exact: true }).press('Tab')
  const width = left.getByRole('spinbutton', { name: /^Ширина, %/ })
  await expect(width).toHaveCount(0)
  await left.getByRole('spinbutton', { name: 'Непрозрачность заливки, %', exact: true }).fill('40')
  await left.getByRole('button', { name: 'Копировать стиль', exact: true }).click()
  const moveDown = left.getByRole('button', { name: 'Переместить Выручка ниже', exact: true })
  await expect(moveDown.locator('svg')).toHaveClass(/lucide-arrow-down/)
  await expect(left.getByRole('button', { name: 'Переместить Выручка выше', exact: true })).toBeDisabled()
  const switchFrames = await left.getByRole('button', { name: 'План', exact: true }).evaluate(async (button) => {
    const incoming = button.closest('[data-series-name]')!.querySelector('.series-row-details')!
    const outgoing = button.closest('.ordered-series-list')!.querySelector('.series-row-details:not([inert])')!
    const read = () => ({
      opening: incoming.getBoundingClientRect().height,
      closing: outgoing.getBoundingClientRect().height,
      visibility: getComputedStyle(outgoing).visibility,
    })
    const frames = [read()]
    ;(button as HTMLButtonElement).click()
    for (let frame = 0; frame < 18; frame++) {
      await new Promise(requestAnimationFrame)
      frames.push(read())
    }
    return frames
  })
  expect(switchFrames.some(({ opening, closing, visibility }) => opening > 0 && closing > 0 && visibility === 'visible')).toBe(true)
  expect(switchFrames.at(-1)?.closing).toBe(0)
  const opacity = left.getByRole('spinbutton', { name: 'Непрозрачность заливки, %', exact: true })
  await expect(opacity).toHaveValue('100')
  await left.getByRole('button', { name: 'Применить', exact: true }).click()
  await expect(opacity).toHaveValue('40')
  await left.getByRole('button', { name: 'Сбросить оформление ряда', exact: true }).click()
  await expect(opacity).toHaveValue('100')
  await left.getByRole('button', { name: 'Выручка', exact: true }).click()
  await expect(opacity).toHaveValue('40')
  await right.getByRole('button', { name: 'Маржа', exact: true }).click()
  await expect(layout.getByRole('spinbutton', { name: 'Ширина группы, %', exact: true })).toHaveValue('60')
  await right.getByRole('spinbutton', { name: 'Толщина линии, px', exact: true }).fill('7')
  await right.getByRole('group', { name: 'Тип линии', exact: true }).getByRole('radio', { name: 'Пунктирная' }).check()
  await expect(right.getByRole('combobox', { name: /Форма линии|Положение ступени|Соединение точек|Переход между значениями/ })).toHaveCount(0)
  await expect(left.getByRole('button', { name: 'Выручка', exact: true })).toBeVisible()
  await expect(left.getByRole('button', { name: 'План', exact: true })).toBeVisible()
  await expect(right.getByRole('button', { name: 'Маржа', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  await page.locator('.settings-panel').evaluate(el => { el.scrollTop = 0 })
  await page.locator('.settings-panel').screenshot({ path: '/tmp/viiiz-dual-appearance-desktop.png' })
  await page.locator('.export-menu > summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG', exact: true }).click()
  const svg = await readFile((await (await download).path())!, 'utf8')
  expect(svg).toContain('stroke-width="7"')
  expect(svg).toContain('fill-opacity="0.4"')
  expect(errors).toEqual([])
})

test('area editor separates fill and contour and remains usable on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'area.csv', mimeType: 'text/csv', buffer: Buffer.from('Месяц,А,Б\nЯнварь,10,15\nФевраль,20,25\nМарт,15,18') })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Двойные оси', exact: true }).click()
  await page.getByRole('region', { name: 'Левая шкала', exact: true }).getByRole('button', { name: 'Области', exact: true }).click()
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  const left = page.getByRole('region', { name: 'Левая шкала · оформление', exact: true })
  const right = page.getByRole('region', { name: 'Правая шкала · оформление', exact: true })
  await expect(page.locator('.dual-axis-series-editor:visible')).toHaveCount(0)
  await left.getByRole('button', { name: 'А', exact: true }).click()
  await expect(left.getByRole('group', { name: 'Заливка области', exact: true })).toBeVisible()
  await expect(left.getByRole('group', { name: 'Контур и маркеры', exact: true })).toBeVisible()
  const opacity = left.getByRole('spinbutton', { name: 'Непрозрачность заливки, %', exact: true })
  await opacity.fill('20')
  await opacity.press('Tab')
  await expect(right.getByRole('group', { name: 'Заливка области', exact: true })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Оси и шкалы', exact: true }).click()
  await page.getByRole('tab', { name: 'Двойные оси', exact: true }).click()
  await expect(opacity).toHaveValue('20')
  const search = page.getByRole('searchbox', { name: 'Поиск по настройкам' })
  await search.fill('прозрачность заливки')
  await page.locator('[data-search-result]').filter({ has: page.locator('.settings-search-result-title', { hasText: /^Непрозрачность заливки, %$/ }) }).first().click()
  await expect(opacity).toBeFocused()
  expect(await left.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(false)
  expect(await right.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(false)
  await left.screenshot({ path: '/tmp/viiiz-dual-appearance-mobile.png' })
})
