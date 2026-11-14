import { expect, test } from '@playwright/test'

for (const [example, projectName] of [
  ['Ключевая ставка Банка России', 'Банк России · ключевая ставка · 2020–2026'],
  ['Температура в Нью-Йорке по дням', 'Температура в Нью-Йорке по дням'],
]) {
  test(`the library backfills and caches the preview for ${example}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    test.setTimeout(60_000)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/editor')
    await page.getByRole('button', { name: example, exact: true }).click()
    await expect(page.locator('.project-name strong')).toHaveText(projectName)
    await expect(page.locator('.project-name')).toContainText('Сохранено в браузере')

    // Navigate directly, bypassing the editor's explicit preview capture.
    await page.goto('/projects')
    const image = page.getByRole('button', { name: `Открыть ${projectName}`, exact: true }).locator('img')
    await expect(image).toHaveAttribute('src', /^data:image\/png;base64,/, { timeout: 30_000 })
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(320)
    const src = await image.getAttribute('src')
    await page.route('**/src/features/projects/renderProjectThumbnail.tsx', (route) => route.abort())
    await page.reload()
    await expect(image).toHaveAttribute('src', src!)
    expect(errors).toEqual([])
  })
}
