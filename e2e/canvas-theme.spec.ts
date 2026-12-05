import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const openCanvas = async (page: import('@playwright/test').Page) => {
  await page.getByRole('tab', { name: 'Холст', exact: true }).click()
  await page.locator('.canvas-settings > summary').click()
}

test('canvas theme changes text and background, survives resizing, and exports in both themes', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/editor')
  await page.getByRole('button', { name: 'Топ стран', exact: true }).click()
  await page.getByRole('button', { name: /Выбрать график/ }).click()
  await page.getByRole('button', { name: 'Круговая', exact: true }).click()
  await page.getByRole('button', { name: 'Настроить оформление' }).click()
  await openCanvas(page)
  const resizeColors = () => page.locator('.plot-resize-handle').evaluateAll((handles) => handles.map((handle) => getComputedStyle(handle, '::after').borderColor))
  const lightResizeColors = await resizeColors()
  const theme = page.getByRole('button', { name: 'Тёмная тема холста', exact: true })
  const light = page.getByRole('button', { name: 'Светлая тема холста', exact: true })
  await expect(light).toHaveAttribute('aria-pressed', 'true')
  await theme.click()
  await expect(theme).toHaveAttribute('aria-pressed', 'true')
  await expect(theme).toHaveCSS('background-color', 'rgb(32, 32, 39)')
  expect(await resizeColors()).toEqual(lightResizeColors)
  await expect(page.locator('.chart-canvas svg rect[fill="#151922"]').first()).toBeVisible()
  await expect(page.locator('.chart-canvas svg text[fill="#f4f4f5"]').first()).toBeVisible()
  const formats = page.getByRole('group', { name: 'Формат холста', exact: true })
  const wide = formats.getByRole('button', { name: /^16:9/ })
  const width = page.getByRole('spinbutton', { name: 'Ширина, px', exact: true })
  const height = page.getByRole('spinbutton', { name: 'Высота, px', exact: true })
  await expect(width).toBeVisible()
  await expect(height).toBeVisible()
  await expect(formats.getByRole('button')).toHaveCount(4)
  await wide.click()
  await expect(wide).toHaveAttribute('aria-pressed', 'true')
  await expect(wide).toHaveCSS('background-color', 'rgb(32, 32, 39)')
  await expect(width).toHaveValue('1000')
  await expect(height).toHaveValue('563')
  await page.locator('.canvas-settings').screenshot({ path: '/tmp/viiiz-canvas-size-and-theme.png' })
  const sizeHelp = page.locator('.canvas-size-grid').getByRole('button', { name: 'Показать подсказку' })
  await sizeHelp.hover()
  await expect(page.getByRole('tooltip')).toContainText('Экспортный размер не меняется.')
  await page.keyboard.press('Escape')
  await expect(page.locator('.chart-canvas svg text[fill="#b7bbc5"]').first()).toBeVisible()
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click()
  await expect(page.locator('.chart-canvas svg rect[fill="#151922"]').first()).toBeVisible()
  await expect(page.locator('.chart-canvas svg text').filter({ hasText: /%$/ })).toHaveCount(10)
  await page.waitForTimeout(300)
  await page.screenshot({ path: '/tmp/viiiz-dark-canvas.png', fullPage: true })
  await page.locator('.export-menu > summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG' }).click()
  const content = await readFile((await (await download).path())!, 'utf8')
  expect(content).toContain('#151922')
  expect(content).toContain('#f4f4f5')
  await page.locator('.export-menu > summary').click()
  await light.click()
  await expect(light).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.chart-canvas svg rect[fill="#ffffff"]').first()).toBeVisible()
  await expect(page.locator('.chart-canvas svg text[fill="#2b2b2b"]').first()).toBeVisible()
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await expect(theme).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.chart-canvas svg rect[fill="#151922"]').first()).toBeVisible()
  await width.fill('850')
  await width.blur()
  await expect(width).toHaveValue('850')
  await expect(height).toHaveValue('563')
  await expect(wide).toHaveAttribute('aria-pressed', 'false')
  expect(errors).toEqual([])
})

test('composition theme changes all panels and common text together', async ({ page }) => {
  await page.goto('/editor')
  await page.getByRole('button', { name: 'Группы респондентов', exact: true }).click()
  await expect(page.getByRole('separator', { name: 'Ширина области графика', exact: true })).toHaveCSS('color', 'rgb(32, 32, 39)')
  await page.getByText('Легенда композиции', { exact: true }).click()
  await page.getByRole('checkbox', { name: 'Общая легенда', exact: true }).press('Space')
  const legend = page.locator('[data-composition-legend] text').first()
  await page.getByRole('tab', { name: 'Холст', exact: true }).click()
  const canvas = page.locator('.canvas-settings')
  await canvas.locator(':scope > summary').click()
  const theme = page.getByRole('button', { name: 'Тёмная тема холста', exact: true })
  await expect(theme).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Светлая тема холста', exact: true }).click()
  await expect(page.locator('.multiples-paper')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(legend).toHaveAttribute('fill', '#2b2b2b')
  await expect(page.getByRole('separator').first()).toHaveCSS('color', 'rgb(32, 32, 39)')
  await theme.click()
  await expect(page.locator('.multiples-paper')).toHaveCSS('background-color', 'rgb(21, 25, 34)')
  await expect(legend).toHaveAttribute('fill', '#f4f4f5')
  await expect(page.locator('[data-composition-text=title] .canvas-rich-text-display')).toHaveCSS('color', 'rgb(244, 244, 245)')
  for (const chart of await page.locator('.multiples-cell svg').all()) {
    await expect(chart.locator('rect[fill="#151922"]').first()).toBeVisible()
    await expect(chart.locator('text[fill="#f4f4f5"]').first()).toBeVisible()
  }
  for (const chart of await page.locator('.multiples-cell .chart-canvas-shell').all()) {
    await expect(chart).toHaveAttribute('data-render-status', 'settled')
  }
  await page.locator('.export-menu > summary').click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать SVG' }).click()
  const content = await readFile((await (await download).path())!, 'utf8')
  expect(content).toContain('#151922')
  expect(content).toContain('#f4f4f5')
})

test('dark canvas renders across chart families', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/editor')
  await page.evaluate(async () => { await import('/src/index.css'); await import('/src/App.css') })
  for (const kind of ['bar', 'line', 'dual-axis', 'bubble', 'heatmap', 'treemap', 'waffle', 'sankey'] as const) {
    await test.step(kind, async () => {
      await page.evaluate(async (kind) => {
        const { auditFixture } = await import('/src/test-fixtures/chartAudit.ts')
        const { renderConfig } = await import('/src/test-fixtures/chartAudit.browser.tsx')
        const { applyCanvasTheme } = await import('/src/core/chartTextStyle.ts')
        const { config } = auditFixture(kind)
        if (kind === 'bar') config.annotations = [{
          id: 'highlight', x: 100, y: 100, width: 220, fontFamily: config.titleText.fontFamily, fontSize: 16,
          textAlign: 'left', backgroundColor: 'transparent', borderColor: 'transparent',
          fragments: [{ id: 'marked', text: 'Акцент', color: '#222222', backgroundColor: '#ffffff', bold: false, italic: false }],
          html: '<span style="background-color:#ffffff">Акцент</span> Обычный текст',
        }]
        renderConfig(kind, applyCanvasTheme({ ...config, title: 'Тёмный холст', showTitle: true }, 'dark'))
      }, kind)
      const canvas = page.locator('#chart-audit-host .chart-canvas-shell')
      await expect(canvas).toHaveAttribute('data-render-status', 'settled')
      await expect(canvas.locator('svg rect[fill="#151922"]').first()).toBeVisible()
      await expect(canvas.locator('svg text[fill="#f4f4f5"]').filter({ hasText: 'Тёмный холст' }).first()).toBeVisible()
      if (kind === 'bar') {
        const annotation = canvas.locator('[data-annotation-id="highlight"] .annotation-foreground')
        await expect(annotation.locator('span').filter({ hasText: 'Акцент' })).toHaveCSS('color', 'rgb(32, 32, 39)')
        await expect(annotation.locator('span').filter({ hasText: 'Обычный текст' })).toHaveCSS('color', 'rgb(244, 244, 245)')
      }
    })
  }
})
