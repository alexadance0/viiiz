import { expect, test } from '@playwright/test'

test('setting help plays a chart demo and respects reduced motion', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({
    name: 'settings.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Период,Продажи,План\nЯнв,20,25\nФев,35,30\nМар,50,45'),
  })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Столбцы', exact: true }).click()
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  const layout = page.locator('.bar-settings')
  await layout.locator('summary').click()
  const widthField = page.getByRole('spinbutton', { name: /Ширина (группы|столбцов), %/ })
  const field = layout.locator(widthField)
  const help = layout.locator('label').filter({ has: widthField }).getByRole('button', { name: 'Показать подсказку' })
  const originalWidth = await field.inputValue()
  const tip = page.getByRole('tooltip')
  const video = tip.locator('video')

  await help.hover()
  await expect(tip).toContainText('Доля места, отведённого категории')
  await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).currentTime)).toBeGreaterThan(.35)
  await expect(video).toHaveJSProperty('loop', true)
  await video.evaluate((element: HTMLVideoElement) => { element.currentTime = element.duration - .15 })
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeLessThan(1)
  await video.hover()
  await expect(tip).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await expect(field).toHaveValue(originalWidth)

  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await layout.locator('summary').focus()
  await page.keyboard.press('Tab')
  await expect(help).toBeFocused()
  await expect(tip.locator('img')).toBeVisible()
  await expect.poll(() => tip.locator('img').evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBe(640)
  await expect(video).toHaveCount(0)
  const bounds = (await tip.boundingBox())!
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390)
  await page.keyboard.press('Tab')
  await expect(tip).toHaveCount(0)
  await expect(field).toHaveValue(originalWidth)
})

test('grid help previews a composition setting without changing it', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({
    name: 'traffic.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Месяц,Поиск,Рассылки\nЯнв,20,5\nФев,35,7\nМар,50,12'),
  })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Сетка графиков', exact: true }).click()
  await page.getByRole('button', { name: '2 колонки, 1 ряд', exact: true }).click()
  for (const index of [1, 2]) await page.getByRole('button', { name: `Добавить график в ячейку ${index}` }).click()
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  await page.getByRole('button', { name: 'Вся композиция', exact: true }).click()
  await page.getByRole('tab', { name: 'Общие шкалы', exact: true }).click()
  const shared = page.locator('.multiples-shared')
  await expect(shared.locator('summary')).toHaveCount(0)
  const setting = shared.getByRole('checkbox', { name: 'Общая шкала значений', exact: true })
  const help = shared.locator('label').filter({
    has: page.getByRole('checkbox', { name: 'Общая шкала значений', exact: true }),
  }).getByRole('button', { name: 'Показать подсказку' })
  const wasChecked = await setting.isChecked()
  await help.hover()
  const tip = page.getByRole('tooltip')
  await expect(tip).toContainText('общий диапазон')
  await expect(tip.locator('video')).toHaveAttribute('src', /multiples-value-scale\.webm$/)
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await expect(setting).toBeChecked({ checked: wasChecked })
})

test('violin and canvas theme show their own demo clips', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({
    name: 'temperature.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Месяц,Температура\nЯнв,19\nФев,21\nМар,24\nАпр,27\nМай,29'),
  })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Violin plot', exact: true }).click()
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  await page.locator('.distribution-settings summary').click()
  const shape = page.getByRole('combobox', { name: 'Форма скрипки', exact: true })
  const shapeHelp = page.locator('label').filter({ has: shape }).getByRole('button', { name: 'Показать подсказку' })
  const tip = page.getByRole('tooltip')
  await shapeHelp.hover()
  await expect(tip).toContainText('разделённая сравнивает две группы')
  await expect(tip.locator('video')).toHaveAttribute('src', /violin-shape\.webm$/)
  await page.keyboard.press('Escape')
  await expect(shape).toHaveValue('full')

  await page.getByRole('tab', { name: 'Холст', exact: true }).click()
  await page.locator('.canvas-settings summary').click()
  const theme = page.getByRole('button', { name: 'Тёмная тема холста', exact: true })
  const themeHelp = page.locator('.canvas-theme-row').getByRole('button', { name: 'Показать подсказку' })
  await themeHelp.hover()
  await expect(tip).toContainText('Меняет фон холста')
  await expect(tip.locator('video')).toHaveAttribute('src', /canvas-theme\.webm$/)
  await expect(theme).toHaveAttribute('aria-pressed', 'false')
})

test('number affixes have demo clips and simple grid controls have no help icon', async ({ page }) => {
  await page.goto('/editor')
  await page.locator('.upload-card input').setInputFiles({
    name: 'values.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Страна,Значение\nКанада,12\nЧили,15\nЯпония,25'),
  })
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Столбцы', exact: true }).click()
  await page.getByRole('button', { name: /Настроить оформление/ }).click()
  await page.getByRole('tab', { name: 'Оси и шкалы', exact: true }).click()
  const grid = page.locator('.grid-settings')
  await grid.locator('summary').click()
  const gridToggles = grid.locator('.settings-checkbox').filter({ hasText: /^(Горизонтальные|Вертикальные) линии$/ })
  await expect(gridToggles).toHaveCount(2)
  await expect(gridToggles.getByRole('button', { name: 'Показать подсказку' })).toHaveCount(0)
  const affixes = page.locator('.number-affix-settings')
  await affixes.locator('summary').click()
  const tip = page.getByRole('tooltip')
  for (const [label, clip] of [['Префикс', 'number-prefix'], ['Суффикс', 'number-suffix']]) {
    const group = affixes.locator('.number-affix-group').first()
    const field = group.getByRole('textbox', { name: label, exact: true })
    const help = group.locator('label').filter({
      has: page.getByRole('textbox', { name: label, exact: true }),
    }).getByRole('button', { name: 'Показать подсказку' })
    await page.mouse.move(30, 180)
    await help.hover()
    await expect(tip.locator('video')).toHaveAttribute('src', new RegExp(`${clip}\\.webm$`))
    await expect(field).toHaveValue('')
    await page.keyboard.press('Escape')
    await expect(tip).toHaveCount(0)
  }
})
