import { expect, test } from '@playwright/test'

test('home intro starts before the page loads and stays skipped on internal navigation', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('viiiz:home-intro-seen', '1')
    const state = window as typeof window & { homeLoadingMarkShown?: boolean }
    state.homeLoadingMarkShown = false
    new MutationObserver(() => {
      if (location.pathname === '/' && document.querySelector('.route-loading .brand-logo--mark')) state.homeLoadingMarkShown = true
    }).observe(document, { childList: true, subtree: true })
  })
  let release!: () => void
  const loading = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/src/pages/HomePage.tsx', async (route) => { await loading; await route.continue() }, { times: 1 })
  const intro = page.locator('.home-intro')
  const heroWordmark = page.locator('.hero-wordmark')
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  try {
    await expect(intro).toBeVisible()
    await expect(intro).toHaveAttribute('data-stage', 'expanded')
    await expect(intro).toHaveCSS('position', 'fixed')
    await expect(page.locator('.route-loading')).toHaveCount(0)
    await expect(intro.locator('.brand-logo-added-stem')).toHaveCount(4)
    await expect(intro.locator('.brand-logo text')).toHaveCount(0)
    await page.waitForTimeout(1_800)
    await expect(heroWordmark).toHaveCount(0)
    await expect(intro).toHaveAttribute('data-stage', 'expanded')
    const expandedTransforms = await intro.locator('.brand-logo-letter').evaluateAll((letters) => letters.map((letter) => getComputedStyle(letter).transform))
    expect(expandedTransforms[0]).not.toBe('none')
    expect(expandedTransforms[1]).toBe('none')
    expect(expandedTransforms[2]).not.toBe('none')
  } finally { release() }

  expect(await page.evaluate(() => (window as typeof window & { homeLoadingMarkShown?: boolean }).homeLoadingMarkShown)).toBe(false)
  await expect(intro).toHaveAttribute('data-stage', 'docking')
  await expect(intro).toHaveCount(0, { timeout: 3_000 })
  await expect(heroWordmark).toBeVisible()
  await expect(page.getByText('Из таблицы — в ясный график.')).toHaveCount(0)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(intro).toHaveAttribute('data-stage', 'color')
  const colorMark = intro.locator('.brand-logo-mark')
  await expect(colorMark).toHaveCSS('animation-name', 'home-logo-color')
  const colorAtStart = await colorMark.evaluate((mark) => getComputedStyle(mark).color)
  await expect.poll(() => colorMark.evaluate((mark) => getComputedStyle(mark).color)).not.toBe(colorAtStart)
  await expect(intro).toHaveAttribute('data-stage', 'expanded')
  await expect(intro).toHaveCount(0, { timeout: 10_000 })
  await expect(heroWordmark).toBeVisible()
  expect(await page.evaluate(() => (window as typeof window & { homeLoadingMarkShown?: boolean }).homeLoadingMarkShown)).toBe(false)
  const galleryLink = page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', { name: 'Галерея', exact: true })
  await galleryLink.click()
  await expect(page).toHaveURL(/\/gallery$/)
  await page.goBack()
  await expect(page.locator('.marketing-page')).toHaveAttribute('aria-busy', 'false')
  await expect(intro).toHaveCount(0)
  await galleryLink.click()
  await page.getByRole('link', { name: 'виииз — главная', exact: true }).click()
  await expect(page.locator('.marketing-page')).toHaveAttribute('aria-busy', 'false')
  await expect(intro).toHaveCount(0)
  const secondTab = await page.context().newPage()
  await secondTab.goto('/')
  await expect(secondTab.locator('.home-intro')).toBeVisible()
  await secondTab.goto('/gallery')
  await secondTab.getByRole('link', { name: 'виииз — главная', exact: true }).click()
  await expect(secondTab.locator('.marketing-page')).toHaveAttribute('aria-busy', 'false')
  await expect(secondTab.locator('.home-intro')).toHaveCount(0)
  await secondTab.close()
})

test('editorial redesign keeps the gallery and animated trails', async ({ page }) => {
  await page.goto('/')

  await expect(page.locator('.symbol-trail-canvas')).toBeAttached()
  await expect(page.locator('.process-stream')).toBeAttached()
  await expect(page.locator('.chart-gallery-section')).toBeVisible()
  await expect(page.locator('.chart-marquee-track').first()).toBeVisible()
  await expect(page.locator('.workflow-transition')).toHaveCount(0)
  await expect(page.locator('.site-header .brand-logo')).toBeVisible()
  await expect(page.locator('.site-header .brand-logo-part')).toHaveCount(3)
  await expect(page.locator('.site-header .brand-logo-added-stem')).toHaveCount(4)
  await expect(page.locator('.site-header .brand-logo-added-stem').first()).toHaveCSS('display', 'none')
  await expect(page.getByRole('link', { name: /Создать график/ }).first()).toHaveCSS('background-color', 'rgb(32, 32, 39)')
  await expect(page.getByRole('link', { name: 'Создать график' })).toHaveCount(1)
})

test('gallery page exposes examples and animated navigation states', async ({ page }) => {
  let release!: () => void
  const loading = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/src/pages/GalleryPage.tsx', async (route) => { await loading; await route.continue() })
  await page.goto('/gallery', { waitUntil: 'domcontentloaded' })
  try {
    const loader = page.getByRole('status', { name: 'Загрузка страницы' })
    await expect(loader).toBeVisible()
    await expect(loader.locator('.brand-logo--mark')).toBeVisible()
    await expect(loader.locator('.brand-logo-letter')).toHaveCount(3)
    await expect(loader).toHaveCSS('color', 'rgb(243, 243, 243)')
    await expect(loader.locator('header, main, section')).toHaveCount(0)
  } finally { release() }
  await expect(page.locator('.route-loading')).toHaveCount(0)

  await expect(page.getByRole('heading', { name: 'Галерея', level: 1 })).toBeVisible()
  await expect(page.locator('.gallery-grid .chart-gallery-card')).toHaveCount(19)
  const cards = page.locator('.gallery-grid')
  await expect(cards.getByRole('button', { name: /в полном размере/ })).toHaveCount(6)
  await expect(cards.getByRole('link')).toHaveCount(0)
  await expect(cards.locator('.chart-gallery-art > svg')).toHaveCount(13)
  const titles = ['ИИ и закон Мура', 'География выручки ASML', 'Рыночная капитализация ASML и Novo Nordisk', 'Гонка моделей ИИ', 'Сакура в Киото стала зацветать раньше', 'Пуффендуй по характеру, Гриффиндор по выбору']
  for (const title of titles) {
    const trigger = cards.getByRole('button', { name: `Открыть график «${title}» в полном размере` })
    await trigger.scrollIntoViewIfNeeded()
    await expect.poll(() => trigger.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
    const scrollBefore = await page.evaluate(() => scrollY)
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: title })
    const image = dialog.getByRole('img', { name: title })
    await expect(image).toBeInViewport()
    await expect(image).toHaveAttribute('src', (await trigger.locator('img').getAttribute('src'))!)
    if (title === titles[0]) await page.keyboard.press('Escape')
    else if (title === titles[1]) await dialog.getByRole('button', { name: 'Закрыть график' }).click()
    else await page.mouse.click(3, 3)
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore)
  }
  const navigation = page.getByRole('navigation', { name: 'Основная навигация' })
  await expect(navigation.getByRole('link')).toHaveCount(4)
  const galleryLink = navigation.getByRole('link', { name: 'Галерея' })
  const blogLink = navigation.getByRole('link', { name: 'Блог' })
  await expect(galleryLink).toHaveClass(/active/)
  await expect(galleryLink).toHaveCSS('color', 'rgb(54, 164, 118)')
  await expect.poll(() => galleryLink.evaluate((element) => getComputedStyle(element, '::after').transform)).not.toBe('none')
  await blogLink.hover()
  await expect(blogLink).toHaveCSS('color', 'rgb(105, 64, 198)')
  await expect.poll(() => blogLink.evaluate((element) => getComputedStyle(element, '::after').transform)).toContain('1, 0, 0, 1')
  const projectsLink = navigation.getByRole('link', { name: 'Мои проекты', exact: true })
  await projectsLink.hover()
  await expect(projectsLink).toHaveCSS('color', 'rgb(52, 84, 245)')
  await expect(page.getByRole('link', { name: 'Поддержать проект' })).toBeVisible()
})

test('blog keeps the editorial card grid responsive and projects remain accessible', async ({ page }) => {
  await page.goto('/blog')

  await expect(page.getByRole('heading', { name: 'Блог', level: 1 })).toBeVisible()
  await expect(page.locator('body')).toHaveCSS('font-family', /Wix Madefor Text/)
  await expect(page.getByRole('heading', { name: 'Блог', level: 1 })).toHaveCSS('font-family', /Wix Madefor Display/)
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => Array.from(document.fonts, (font) => `${font.family.replaceAll('"', '')}:${font.status}`))).toContain('Wix Madefor Text:loaded')
  expect(await page.evaluate(() => Array.from(document.fonts, (font) => `${font.family.replaceAll('"', '')}:${font.status}`))).toContain('Wix Madefor Display:loaded')
  await expect(page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', { name: 'Блог' })).toHaveClass(/active/)
  const cards = page.locator('.blog-card')
  await expect(cards).toHaveCount(28)
  await expect.poll(() => cards.first().evaluate((element) => getComputedStyle(element, '::before').borderColor)).toBe('rgb(32, 32, 39)')
  await expect(cards.first()).toHaveCSS('border-radius', '0px')
  await expect(page.locator('.blog-grid')).toHaveCSS('grid-template-columns', /\S+ \S+ \S+ \S+/)
  expect((await cards.first().boundingBox())!.height).toBeLessThan(500)

  const firstArticle = page.getByRole('link', { name: 'Читать: Как выбрать график и не исказить данные' })
  const firstTitle = firstArticle.getByRole('heading', { level: 2 })
  const linkedCard = firstArticle.locator('.blog-card')
  await firstArticle.scrollIntoViewIfNeeded()
  const titleBeforeHover = await firstTitle.boundingBox()
  await firstArticle.hover()
  await expect.poll(() => linkedCard.evaluate((element) => getComputedStyle(element, '::before').borderColor)).toBe('rgb(219, 90, 90)')
  await expect.poll(() => linkedCard.evaluate((element) => getComputedStyle(element, '::before').transform)).not.toBe('none')
  await expect(firstTitle).toHaveCSS('text-decoration-line', 'none')
  const titleAfterHover = await firstTitle.boundingBox()
  expect(titleAfterHover).toEqual(titleBeforeHover)
  await firstArticle.click()
  await expect(page).toHaveURL('/blog/kak-vybrat-grafik')
  await expect(page.getByRole('heading', { name: 'Как выбрать график и не исказить данные', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Начните с вопроса' })).toBeVisible()
  await expect(page.locator('.article-body > header')).toHaveCSS('text-align', 'center')
  await expect(page.locator('.article-body > header .blog-card-meta')).toHaveCSS('justify-content', 'center')
  await page.getByRole('link', { name: 'Все статьи' }).click()
  await expect(page).toHaveURL('/blog')

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.blog-grid')).toHaveCSS('grid-template-columns', /^\S+$/)

  await page.goto('/blog?edit=1')
  const uploads = page.locator('.blog-cover-upload input')
  await expect(uploads).toHaveCount(28)
  await uploads.first().setInputFiles('public/favicon.svg')
  await expect(page.locator('.blog-card').first().locator('img')).toBeVisible()

  await page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', { name: 'Мои проекты', exact: true }).click()
  await expect(page).toHaveURL('/projects')
  await expect(page.getByRole('heading', { name: 'Мои проекты', exact: true })).toBeVisible()
})

test('site section headings align and footers start below the first screen', async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 2400 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    await page.goto('/projects')
    await expect(page.getByText('Здесь будут ваши графики')).toBeVisible()
    const checkFooter = async () => {
      const footer = page.getByRole('contentinfo')
      await expect(footer).toBeAttached()
      expect((await footer.boundingBox())!.y).toBeGreaterThanOrEqual(viewport.height)
      await footer.scrollIntoViewIfNeeded()
      await expect(footer).toBeInViewport()
      await footer.getByRole('link', { name: 'Наверх' }).click()
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
    }

    const readHeading = async () => {
      const heading = page.getByRole('heading', { level: 1 })
      await expect(heading).toBeVisible()
      return heading.evaluate((element) => {
        const description = element.nextElementSibling!
        const title = element.getBoundingClientRect()
        const subtitle = description.getBoundingClientRect()
        return {
          left: title.left,
          top: title.top,
          titleSize: getComputedStyle(element).fontSize,
          subtitleLeft: subtitle.left,
          subtitleTop: subtitle.top,
          subtitleSize: getComputedStyle(description).fontSize,
        }
      })
    }

    await checkFooter()
    const projectsHeading = await readHeading()
    for (const path of ['/gallery', '/blog', '/mcp']) {
      await page.goto(path)
      const heading = await readHeading()
      // The MCP introduction uses a larger lead paragraph.
      if (path === '/mcp') {
        expect(heading).toEqual({ ...projectsHeading, subtitleTop: projectsHeading.subtitleTop + 6, subtitleSize: '17px' })
      } else {
        expect(heading).toEqual(projectsHeading)
      }
      await checkFooter()
    }
    await page.goto('/blog/kak-vybrat-grafik')
    await checkFooter()
  }
})
