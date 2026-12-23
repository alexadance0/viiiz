import { test, expect } from '@playwright/test'

test('MCP guide switches clients and copies connection details', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/gallery')
  const link = page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', { name: 'MCP' })
  await link.click()
  await expect(link).toHaveCSS('color', 'rgb(255, 89, 100)')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Виииз MCP')
  await page.evaluate(() => document.fonts.ready)
  const read = () => page.evaluate(() => navigator.clipboard.readText())
  await main.getByText('Скопировать адрес').click()
  const url = await read()
  expect(url).toBe(await main.locator('code').innerText())
  for (const [client, text] of [['Claude', 'No sign-in'], ['Gemini CLI', 'gemini mcp add'], ['Другие', 'Streamable HTTP'], ['ChatGPT', 'Без аутентификации']]) {
    await main.getByRole('button', { name: client }).click()
    await expect(main.getByRole('region', { name: client })).toContainText(text)
    await main.getByRole('button', { name: /Скопировать/ }).click()
    expect(await read()).toBe(client === 'Gemini CLI' ? 'gemini mcp add --transport http viiiz ' + url : url)
  }
  const selected = main.getByRole('button', { name: 'ChatGPT' })
  await expect(selected).toHaveCSS('color', 'rgb(255, 89, 100)')
  const current = main.locator('figure[data-offset="0"]')
  await current.scrollIntoViewIfNeeded()
  await expect(main.locator('.mcp-slides figure:visible')).toHaveCount(3)
  await expect(current).toContainText('@Виииз Покажи динамику')
  await expect.poll(async () => {
    const center = await current.boundingBox()
    const side = await main.locator('figure[data-offset="1"]').boundingBox()
    return center!.width > side!.width
  }).toBe(true)
  await main.getByRole('button', { name: 'Предыдущий пример' }).click()
  await expect(current).toContainText('частоту поиска')
  await main.getByRole('button', { name: 'Следующий пример' }).click()
  await expect(current).toContainText('динамику инвестиций')
  await page.keyboard.press('ArrowRight')
  await expect(current).toContainText('заказы по месяцам')
  await expect(page.locator('footer a[href="/mcp"]')).toBeAttached()
  for (const width of [320,375,390,480,540,541,600,610,721,768,820,1024]) {
    await page.setViewportSize({width,height:800})
    expect(await page.evaluate(() => document.documentElement.scrollWidth), String(width)).toBe(width)
  }
})

test('MCP ribbon animates only when motion is enabled and fits mobile screens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/mcp')
  const ribbon = page.locator('.mcp-ribbon')
  const snapshot = () => ribbon.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  const painted = () => ribbon.evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
    let count = 0
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) count++
    return count > width * height * 0.1
  })
  await expect.poll(painted).toBe(true)
  const still = await snapshot()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(async () => (await snapshot()) !== still).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(async () => (await snapshot()) === still).toBe(true)
  await page.setViewportSize({ width: 375, height: 812 })
  await expect.poll(painted).toBe(true)
  await expect(ribbon).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
})
