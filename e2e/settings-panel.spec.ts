import { expect, test, type Page } from '@playwright/test'

async function openEditor(page: Page, kind = 'Столбцы') {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({ name: 'settings.csv', mimeType: 'text/csv', buffer: Buffer.from(kind === 'Точечный' ? 'X,Продажи,План\n1,20,25\n2,35,30\n3,50,45' : 'Категория,Продажи,План\nАльфа,20,25\nБета,35,30\nГамма,50,45') })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: kind, exact: true }).click()
  const plan = page.getByRole('checkbox', { name: 'План', exact: true })
  if (kind !== 'Двойные оси' && await plan.count() && !await plan.first().isChecked()) await plan.press('Space')
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  await expect(page.locator('.chart-canvas-shell').first()).toHaveAttribute('data-render-status', 'settled')
}

test('inspector navigation never covers its heading and every last control is reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await openEditor(page)
  const panel = page.locator('.settings-panel')
  await panel.locator('.series-name-button').first().click()
  await expect(panel.locator('.series-editor')).toBeVisible()
  for (const top of [0, 30, 80, 180, 10000]) {
    await panel.evaluate((element, top) => { element.scrollTop = top }, top)
    const positions = await panel.evaluate(element => {
      const bounds = element.getBoundingClientRect(), header = element.querySelector('.panel-title')!.getBoundingClientRect(), nav = element.querySelector('.settings-navigation')!.getBoundingClientRect()
      return { overlap: Math.max(0, Math.min(header.bottom, nav.bottom) - Math.max(header.top, nav.top, bounds.top)), navTop: nav.top, panelTop: bounds.top }
    })
    expect(positions.overlap).toBeLessThan(1)
    expect(positions.navTop).toBeGreaterThanOrEqual(positions.panelTop - 1)
  }
  await expect.poll(() => panel.evaluate(element => element.scrollHeight - element.clientHeight - element.scrollTop)).toBeLessThan(2)
  const reset = panel.locator('.series-editor .reset-element').last()
  await expect(reset).toBeInViewport()
  expect(['rgb(85, 81, 94)', 'rgb(32, 32, 39)']).toContain(await reset.evaluate(element => getComputedStyle(element).color))
  await panel.screenshot({ path: '/tmp/viiiz-settings-bottom-final.png' })
  await panel.evaluate(element => { element.scrollTop = 0 })
  await expect(panel.locator('.panel-title h2')).toHaveCSS('font-size', '18px')
  await expect(panel.locator('.series-editor>header strong')).toHaveCSS('font-size', '14px')
  await expect(panel.getByRole('group', { name: 'Столбцы', exact: true }).locator('label').first()).toHaveCSS('font-size', '12px')
  await page.screenshot({ path: '/tmp/viiiz-settings-refresh-final.png', fullPage: true })
})

test('opacity slider, exact value, chart and undo stay in sync', async ({ page }) => {
  await openEditor(page)
  const panel = page.locator('.settings-panel')
  await panel.locator('.series-name-button').first().click()
  const editor = panel.locator('.series-editor')
  const slider = editor.getByRole('slider', { name: 'Непрозрачность заливки, %', exact: true })
  const number = editor.getByRole('spinbutton', { name: 'Непрозрачность заливки, %', exact: true })
  await number.fill('37')
  await number.press('Tab')
  await expect(slider).toHaveValue('37')
  await slider.focus()
  await slider.press('ArrowLeft')
  await expect(number).toHaveValue('36.9')
  await slider.press('Home')
  await expect(number).toHaveValue('0')
  await slider.press('End')
  await expect(number).toHaveValue('100')
  const bounds = (await slider.boundingBox())!
  await page.mouse.move(bounds.x + bounds.width - 8, bounds.y + bounds.height / 2)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect.poll(async () => Number(await number.inputValue())).toBeGreaterThanOrEqual(48)
  await expect.poll(async () => Number(await number.inputValue())).toBeLessThanOrEqual(52)
  await expect(page.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled')
  const opacity = Number(await number.inputValue()) / 100
  const painted = await page.locator('.chart-canvas svg path[fill-opacity]').evaluateAll(paths => paths.map(path => Number(path.getAttribute('fill-opacity'))))
  expect(painted.some(value => Math.abs(value - opacity) < .01)).toBe(true)
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect(number).toHaveValue('100')
  await expect(slider).toHaveValue('100')
})

test('search navigates to an exact field below the pinned navigation', async ({ page }) => {
  await openEditor(page)
  const panel = page.locator('.settings-panel'), search = panel.getByRole('searchbox', { name: 'Поиск по настройкам' })
  await search.fill('Размер холста')
  await panel.locator('[data-search-result]').first().click()
  await expect(search).toHaveValue('')
  await expect(panel.getByRole('tab', { name: 'Холст', exact: true })).toHaveAttribute('aria-selected', 'true')
  const focused = await panel.evaluate(element => {
    const control = document.activeElement as HTMLElement, nav = element.querySelector('.settings-navigation')!.getBoundingClientRect()
    return { inside: element.contains(control), top: control.getBoundingClientRect().top, navBottom: nav.bottom }
  })
  expect(focused.inside).toBe(true)
  expect(focused.top).toBeGreaterThanOrEqual(focused.navBottom - 1)
})

test('a narrow inspector stays inside the viewport and scrolls to the bottom', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openEditor(page)
  const panel = page.locator('.settings-panel')
  await panel.scrollIntoViewIfNeeded()
  await panel.getByRole('tab', { name: 'Текст', exact: true }).click()
  await panel.locator('.heading-settings>summary').click()
  await panel.locator('.heading-settings .text-style-editor>summary').first().click()
  await panel.evaluate(element => { element.scrollTop = element.scrollHeight })
  const dimensions = await panel.evaluate(element => ({ overflow: element.scrollWidth - element.clientWidth, remaining: element.scrollHeight - element.clientHeight - element.scrollTop, width: element.getBoundingClientRect().width }))
  expect(dimensions.overflow).toBeLessThan(2)
  expect(dimensions.remaining).toBeLessThan(2)
  expect(dimensions.width).toBeLessThanOrEqual(390)
  await page.screenshot({ path: '/tmp/viiiz-settings-mobile-final.png', fullPage: true })
})

test('every category uses the same hierarchy and can reach its final controls', async ({ page }) => {
  await openEditor(page)
  const panel = page.locator('.settings-panel')
  for (const [category, section] of [['Столбцы', 'Компоновка столбцов'], ['Оси и шкалы', 'Положение и подписи'], ['Текст', 'Заголовок и подзаголовок'], ['Холст', 'Размер и фон'], ['Аннотации и акценты', '']] as const) {
    await panel.getByRole('tab', { name: category, exact: true }).click()
    if (section) {
      const summary = panel.locator('.settings-group>summary').filter({ hasText: new RegExp(`^${section}$`) }).first()
      if (await summary.count() && !await summary.evaluate(element => (element.parentElement as HTMLDetailsElement).open)) await summary.click()
    } else {
      await panel.getByRole('button', { name: 'Текст', exact: true }).click()
      await panel.getByRole('button', { name: 'Добавить в центр', exact: true }).click()
      await expect(panel.getByRole('region', { name: 'Свойства аннотации' })).toBeVisible()
    }
    await panel.evaluate(element => { element.scrollTop = element.scrollHeight })
    expect(await panel.evaluate(element => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThan(2)
    await panel.evaluate(element => { element.scrollTop = 0 })
    await expect(panel.locator('.settings-category-title')).toHaveCSS('font-size', '14px')
    await panel.screenshot({ path: `/tmp/viiiz-settings-${category.replaceAll(' ', '-')}-v3.png` })
  }
})

test('search focuses the exact value beside an opacity slider', async ({ page }) => {
  await openEditor(page)
  const panel = page.locator('.settings-panel')
  await panel.getByRole('searchbox', { name: 'Поиск по настройкам' }).fill('Непрозрачность заливки')
  await panel.locator('[data-search-result]').filter({ has: page.locator('.settings-search-result-title').filter({ hasText: /^Непрозрачность заливки, %$/ }) }).first().click()
  const value = panel.getByRole('spinbutton', { name: 'Непрозрачность заливки, %', exact: true })
  await expect(value).toBeFocused()
  await value.fill('23')
  await value.press('Tab')
  await expect(panel.getByRole('slider', { name: 'Непрозрачность заливки, %', exact: true })).toHaveValue('23')
})

for (const kind of ['Линия', 'Двойные оси', 'Точечный', 'Область', 'Histogram']) {
  test(`${kind}: inspector keeps its controls legible and scrollable`, async ({ page }) => {
    await openEditor(page, kind)
    const panel = page.locator('.settings-panel')
    const section = panel.locator('details.settings-group:visible').first()
    if (await section.count()) {
      if (!await section.evaluate(element => (element as HTMLDetailsElement).open)) await section.locator(':scope>summary').click()
      await expect(section.locator(':scope>summary')).toHaveCSS('font-size', '13px')
    }
    await panel.evaluate(element => { element.scrollTop = element.scrollHeight })
    expect(await panel.evaluate(element => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThan(2)
    expect(await panel.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThan(2)
    await panel.evaluate(element => { element.scrollTop = 0 })
    await panel.screenshot({ path: `/tmp/viiiz-inspector-${kind.replaceAll(' ', '-')}-v4.png` })
  })
}

test('category colors and full-width templates return without covering the header', async ({ page }) => {
  await openEditor(page)
  const panel = page.locator('.settings-panel')
  const templates = panel.getByRole('button', { name: 'Шаблоны', exact: true })
  await expect(templates).toHaveCSS('font-size', '14px')
  expect((await templates.boundingBox())!.width).toBeGreaterThan(300)
  for (const [name, color] of [['Столбцы', 'rgb(25, 35, 227)'], ['Текст', 'rgb(224, 51, 171)'], ['Холст', 'rgb(189, 75, 18)'], ['Аннотации и акценты', 'rgb(54, 164, 118)']] as const) {
    const tab = panel.getByRole('tab', { name, exact: true })
    await tab.click()
    await expect(tab).toHaveCSS('color', color)
    await expect(panel.locator('.settings-category-title')).toHaveCSS('color', color)
  }
  await panel.screenshot({ path: '/tmp/viiiz-settings-colors-restored.png' })
})
