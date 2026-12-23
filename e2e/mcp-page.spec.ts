import { test, expect } from '@playwright/test'

test('MCP guide shows an editable example and copies the setup details', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/gallery')
  await page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', { name: 'MCP' }).click()
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toContainText('ChatGPT')
  await page.evaluate(() => document.fonts.ready)
  await page.setViewportSize({width:375,height:844})
  const read = () => page.evaluate(() => navigator.clipboard.readText())
  await main.getByText('Скопировать запрос').click()
  expect(await read()).toContain('2019\t')
  await main.getByText('Правка в чате').click()
  await expect(main.getByRole('img')).toHaveAttribute('src','/examples/markets.png')
  await expect(main.getByRole('link', {name:'Открыть в Виииз'})).toHaveAttribute('href','/editor?example=markets')
  await main.getByText('Скопировать правку').click()
  expect(await read()).toMatch(/^Теперь покажи каждый регион отдельно/)
  await main.getByRole('link', {name:'Как подключить'}).click()
  await expect(page).toHaveURL(/mcp#connect$/)
  await main.getByText('Скопировать адрес').click()
  expect(await read()).toBe(await main.locator('code').innerText())
  await expect(page.locator('footer a[href="/mcp"]')).toBeAttached()
  for (const width of [320,375,390,480,540,541,600,610,721,768,820,1024]) {
    await page.setViewportSize({width,height:800})
    expect(await page.evaluate(() => document.documentElement.scrollWidth), String(width)).toBe(width)
  }
})
