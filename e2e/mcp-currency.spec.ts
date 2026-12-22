import { expect, test } from '@playwright/test'
import { createChartFile } from '../src/mcp/chart'
import { currencyData } from '../src/mcp/currencyData.fixture'

test('MCP currency project renders readable years and percent labels', async ({ page }) => {
  const source = 'Источник: BIS; расчёты ФРС США'
  const file = createChartFile({ title: 'Валютная структура банковских обязательств', kind: 'line', xLabel: 'Год', yLabels: ['Доллар США', 'Евро', 'Фунт стерлингов', 'Японская иена', 'Другие валюты'], source, xFormat: 'year', xStep: 5, ySuffix: '%', rows: currencyData.map(([x, ...values]) => ({ x, values })) })
  await page.goto('/editor')
  await page.getByLabel('Открыть файл проекта', { exact: true }).setInputFiles({ name: 'currency.viiiz', mimeType: 'application/json', buffer: Buffer.from(file) })
  const chart = page.locator('.chart-canvas-shell').first()
  await expect(chart).toHaveAttribute('data-render-status', 'settled')
  // Five-year calendar ticks align to multiples of five, including when data starts in 1999.
  for (const year of [2000, 2005, 2010, 2015, 2020]) await expect(chart).toContainText(String(year))
  await expect(chart).not.toContainText('2 000')
  await expect(chart).toContainText('20%')
  await expect(chart).toContainText(source)
  await chart.screenshot({ path: '/tmp/viiiz-mcp-currency.png' })
})
