import { expect, test } from '@playwright/test'
import { markOutlineCornerOverlap } from '../src/components/brandMarkGeometry'
import { upcomingImpulsePause, upcomingLetterFillDelay, upcomingLetterFillDuration, upcomingLetterSlideDelay, upcomingLetterSlideDuration, upcomingRootDelay, upcomingTrailGlowLag } from '../src/components/upcomingLogoTiming'

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`upcoming logo draws in place and plays only once at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/')
    const section = page.getByRole('region', { name: 'Скоро', exact: true })
    await expect(section).toHaveAttribute('data-animate', 'ready', { timeout: 10_000 })
    const logo = section.getByRole('img', { name: 'вииииз', exact: true })
    const sides = logo.locator('.brand-logo-upcoming-side')
    const diagonals = logo.locator('.brand-logo-upcoming-diagonal')
    const fills = logo.locator('.brand-logo-upcoming-fill')
    const glow = logo.locator('.brand-logo-upcoming-glow')
    const trailGlow = logo.locator('.brand-logo-trail-glow')
    const fillOpacity = () => fills.first().evaluate((fill) => Number(getComputedStyle(fill).opacity))
    const glowOpacity = () => glow.evaluate((layer) => Number(getComputedStyle(layer).opacity))
    const rootPixels = logo.locator('.brand-logo-root-pixel')
    const pixelBatches = logo.locator('.brand-logo-root-pixels')
    await expect(diagonals).toHaveCount(4)
    expect(await rootPixels.evaluateAll((cells) => cells.every((cell) => {
      const rect = cell.querySelector('rect')!
      const symbol = cell.querySelector('text')!
      return symbol.textContent?.length === 1 && getComputedStyle(rect).fill === 'rgb(255, 89, 100)' && getComputedStyle(symbol).fill === 'rgb(181, 24, 52)'
    }))).toBe(true)
    await expect(diagonals.first()).toHaveCSS('stroke-linecap', 'butt')
    await expect(fills).toHaveCount(2)
    await expect(fills.first()).toHaveCSS('fill-opacity', '1')
    await expect(rootPixels.first().locator('rect')).toHaveAttribute('width', '32')
    await expect(logo).toHaveCSS('opacity', '0')
    await page.evaluate(() => document.fonts.ready)
    const scrollNear = async () => {
      await logo.evaluate(async (element) => {
        const bottom = element.getBoundingClientRect().bottom + scrollY
        window.scrollTo(0, bottom - innerHeight + 20)
        // Let the visibility observer process the new scroll position.
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      })
    }
    const scrollIntoView = async () => {
      await logo.evaluate((element) => {
        const bounds = element.getBoundingClientRect()
        window.scrollTo(0, scrollY + bounds.top + bounds.height / 2 - innerHeight * 0.6)
      })
    }
    await scrollNear()
    expect(await logo.evaluate((element) => element.getBoundingClientRect().bottom)).toBeLessThan(viewport.height)
    await expect(section).toHaveAttribute('data-animate', 'ready')
    const animationCount = () => logo.evaluate((element) => element.getAnimations({ subtree: true }).length)
    expect(await animationCount()).toBe(0)
    await scrollIntoView()
    await expect.poll(() => logo.evaluate((element) => element.getAnimations({ subtree: true }).some((animation) => animation.playState === 'running'))).toBe(true)
    expect(await animationCount()).toBeLessThan(await rootPixels.count())
    const scrollPosition = await page.evaluate(() => scrollY)
    const setFrame = (time: number) => logo.evaluate((element, time) => element.getAnimations({ subtree: true }).forEach((animation) => {
      animation.pause()
      animation.currentTime = time
    }), time)
    const diagonalWindow = () => diagonals.first().evaluate((line) => {
      const style = getComputedStyle(line)
      return { length: parseFloat(style.strokeDasharray), start: -parseFloat(style.strokeDashoffset), width: style.strokeWidth }
    })
    await setFrame(750)
    await expect(diagonals.first()).toHaveCSS('opacity', '1')
    const approach = await diagonalWindow()
    await page.screenshot({ path: `output/home-upcoming-incoming-${viewport.width}.png` })
    await setFrame(1370)
    const settling = await diagonalWindow()
    expect(settling.start).toBeGreaterThan(approach.start)
    expect(settling.start + settling.length).toBeGreaterThan(approach.start + approach.length)
    expect(settling.width).toBe(approach.width)
    await setFrame(1450)
    const resting = await diagonalWindow()
    expect(resting.start + resting.length).toBeCloseTo(1, 4)
    expect(resting.width).toBe(approach.width)
    await expect(diagonals.first()).toHaveCSS('opacity', '1')
    expect(await fillOpacity()).toBe(0)
    const joins = await logo.locator('.brand-logo-upcoming-letter').first().evaluate((letter, overlap) => {
      const [top, bottom] = [...letter.querySelectorAll<SVGPathElement>('.brand-logo-upcoming-diagonal')]
      const [left, right] = [...letter.querySelectorAll<SVGPathElement>('.brand-logo-upcoming-side')]
      const diagonalStart = (path: SVGPathElement) => path.getPointAtLength(-parseFloat(getComputedStyle(path).strokeDashoffset) * path.getTotalLength())
      const startCorner = (path: SVGPathElement) => path.getPointAtLength(overlap)
      const end = (path: SVGPathElement, inset = 0) => path.getPointAtLength(path.getTotalLength() - inset)
      const distance = (from: DOMPoint, to: DOMPoint) => Math.hypot(from.x - to.x, from.y - to.y)
      return [distance(diagonalStart(top), end(right, overlap)), distance(end(top), startCorner(left)), distance(diagonalStart(bottom), end(left, overlap)), distance(end(bottom), startCorner(right))]
    }, markOutlineCornerOverlap)
    expect(Math.max(...joins)).toBeLessThan(0.01)
    const visibleBlackLetters = () => logo.evaluate((element) => {
      const clip = element.querySelector('clipPath[id$="-side-reveal"]')!
      const [left, right] = clip.querySelectorAll('rect')
      const matrix = (element as unknown as SVGSVGElement).getScreenCTM()!
      const edge = (x: number) => new DOMPoint(x, 0).matrixTransform(matrix).x
      const leftLimit = edge(Number(left.getAttribute('x')) + Number(left.getAttribute('width')))
      const rightLimit = edge(Number(right.getAttribute('x')))
      return [...element.querySelectorAll('.brand-logo-upcoming-solids path, .brand-logo-upcoming-edges .brand-logo-edge')].map((letter) => {
        const bounds = letter.getBoundingClientRect()
        const width = Math.max(0, Math.min(bounds.right, leftLimit) - bounds.left)
          + Math.max(0, bounds.right - Math.max(bounds.left, rightLimit))
        return { width, fullWidth: bounds.width, opacity: getComputedStyle(letter).opacity, clipped: letter.closest('[clip-path]')?.getAttribute('clip-path') === `url(#${clip.id})` }
      })
    })
    await setFrame(upcomingLetterSlideDelay)
    expect((await visibleBlackLetters()).every(({ width, clipped }) => width === 0 && clipped)).toBe(true)
    await setFrame(upcomingLetterSlideDelay + 160)
    const sliding = await visibleBlackLetters()
    expect(sliding.every(({ opacity }) => opacity === '1')).toBe(true)
    expect(sliding.some(({ width, fullWidth }) => width > 0 && width < fullWidth)).toBe(true)
    await setFrame(upcomingLetterSlideDelay + upcomingLetterSlideDuration)
    expect((await visibleBlackLetters()).every(({ width, fullWidth }) => Math.abs(width - fullWidth) < 0.01)).toBe(true)
    await expect(logo.locator('.brand-logo-upcoming-solids path').first()).toHaveCSS('opacity', '1')
    expect(await fillOpacity()).toBe(0)
    const fillHeight = (await fills.first().boundingBox())!.height
    await setFrame(upcomingLetterSlideDelay + upcomingLetterSlideDuration + upcomingImpulsePause / 2)
    expect(await fillOpacity()).toBe(0)
    await expect(glow).toHaveCSS('opacity', '0')
    await expect(pixelBatches.first()).toHaveCSS('opacity', '0')
    await setFrame(upcomingRootDelay)
    expect(await fillOpacity()).toBe(0)
    await expect(glow.first()).toHaveCSS('opacity', '0')
    await expect(pixelBatches.first()).toHaveCSS('opacity', '0')
    await setFrame(upcomingLetterFillDelay + upcomingLetterFillDuration / 2)
    expect((await fills.first().boundingBox())!.height).toBeCloseTo(fillHeight)
    const midFill = await fillOpacity()
    expect(midFill).toBeGreaterThan(0)
    expect(midFill).toBeLessThan(1)
    const midGlow = await glowOpacity()
    expect(midGlow).toBeGreaterThan(0.25)
    expect(midGlow).toBeLessThan(0.6)
    expect(await trailGlow.first().evaluate((layer) => Number(getComputedStyle(layer).fillOpacity))).toBeGreaterThan(0.2)
    const trailDelays = await trailGlow.evaluateAll((layers) => layers.flatMap((layer) => [...layer.querySelectorAll('circle')].map((circle) => [
      `${circle.cx.baseVal.value}:${circle.cy.baseVal.value}`,
      Math.round(parseFloat(getComputedStyle(layer).animationDelay) * 1000),
    ] as const)))
    const tileDelays = await rootPixels.evaluateAll((cells) => cells.map((cell) => {
      const rect = cell.querySelector('rect')!
      return [`${rect.x.baseVal.value + rect.width.baseVal.value / 2}:${rect.y.baseVal.value + rect.height.baseVal.value / 2}`,
        Math.round(parseFloat(getComputedStyle(cell.parentElement!).animationDelay) * 1000)] as const
    }))
    expect(Object.fromEntries(trailDelays)).toEqual(Object.fromEntries(tileDelays.map(([position, delay]) => [position, delay + upcomingTrailGlowLag])))
    const lastTrailDelay = Math.max(...trailDelays.map(([, delay]) => delay))
    const lastTrail = trailGlow.and(logo.locator(`[style*="animation-delay: ${lastTrailDelay}ms"]`))
    await expect(lastTrail).toHaveCSS('fill-opacity', '0')
    expect(await fills.evaluateAll((letters) => letters.map((letter) => Number(getComputedStyle(letter).opacity)))).toEqual([midFill, midFill])
    expect(await rootPixels.evaluateAll((cells, start) => cells.filter((cell) => {
      const style = getComputedStyle(cell.parentElement!)
      return Math.round(Number.parseFloat(style.animationDelay) * 1000) === start && Number(style.opacity) > 0
    }).length, upcomingRootDelay)).toBe(6)
    await setFrame(upcomingLetterFillDelay + upcomingLetterFillDuration)
    expect(await fillOpacity()).toBe(1)
    const peakGlow = await glowOpacity()
    expect(peakGlow).toBeGreaterThan(0.8)
    await expect(pixelBatches.first()).not.toHaveCSS('opacity', '0')
    await expect(pixelBatches.last()).toHaveCSS('opacity', '0')
    await setFrame(upcomingLetterFillDelay + 650)
    const fadingGlow = await glowOpacity()
    expect(fadingGlow).toBeGreaterThan(0.2)
    expect(fadingGlow).toBeLessThan(peakGlow)
    await setFrame(lastTrailDelay + 100)
    await expect(trailGlow.first()).toHaveCSS('fill-opacity', '0')
    expect(await lastTrail.evaluate((layer) => Number(getComputedStyle(layer).fillOpacity))).toBeGreaterThan(0.3)
    await logo.evaluate((element) => element.getAnimations({ subtree: true }).forEach((animation) => animation.play()))
    await expect.poll(() => logo.evaluate((element) => element.getAnimations({ subtree: true }).every((animation) => animation.playState === 'finished'))).toBe(true)
    await expect(section).toHaveAttribute('data-animate', 'false')
    expect(await logo.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0)
    expect(await page.evaluate(() => scrollY)).toBe(scrollPosition)
    await expect(sides.first()).toHaveCSS('stroke-dashoffset', '0px')
    expect(await diagonalWindow()).toEqual(resting)
    await expect(logo.locator('.brand-logo-upcoming-solids path').first()).toHaveCSS('opacity', '1')
    expect(await fillOpacity()).toBe(1)
    expect(await pixelBatches.evaluateAll((batches) => batches.every((batch) => getComputedStyle(batch).opacity === '1'))).toBe(true)
    await expect(glow.first()).toHaveCSS('opacity', '0')
    const rootsStayWithinWord = await logo.evaluate((element) => {
      const left = element.querySelector('.brand-logo-edge-start')!.getBoundingClientRect().left
      const right = element.querySelector('.brand-logo-edge-end')!.getBoundingClientRect().right
      const { top, bottom } = element.querySelector('.brand-logo-upcoming-solids path')!.getBoundingClientRect()
      return [...element.querySelectorAll('.brand-logo-root-pixel')].every((pixel) => {
        const bounds = pixel.getBoundingClientRect()
        return bounds.left >= left && bounds.right <= right && (bounds.bottom <= top || bounds.top >= bottom)
      })
    })
    expect(rootsStayWithinWord).toBe(true)
    const tileWidths = await logo.locator('.brand-logo-root-pixel rect').evaluateAll((tiles) =>
      tiles.map((tile) => tile.getBoundingClientRect().width))
    expect(Math.max(...tileWidths) - Math.min(...tileWidths)).toBeLessThan(0.01)
    const letterHeights = await logo.evaluate((element) => {
      const side = element.querySelector<SVGPathElement>('.brand-logo-upcoming-side')!
      const redHeight = side.getBoundingClientRect().height + Number(side.parentElement!.getAttribute('stroke-width')) * side.getScreenCTM()!.d
      const blackHeight = element.querySelector('.brand-logo-upcoming-solids path')!.getBoundingClientRect().height
      return [redHeight, blackHeight]
    })
    expect(letterHeights[0]).toBeCloseTo(letterHeights[1], 2)
    await page.screenshot({ path: `output/home-upcoming-${viewport.width}.png` })
    const finishedTimes = await logo.evaluate((element) => element.getAnimations({ subtree: true }).map((animation) => animation.currentTime))
    await scrollNear()
    await expect(sides.first()).toHaveCSS('stroke-dashoffset', '0px')
    await expect(logo.locator('.brand-logo-upcoming-solids path').first()).toHaveCSS('opacity', '1')
    await scrollIntoView()
    await expect(sides.first()).toHaveCSS('stroke-dashoffset', '0px')
    expect(await logo.evaluate((element) => element.getAnimations({ subtree: true }).map((animation) => animation.currentTime))).toEqual(finishedTimes)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(section).toHaveAttribute('data-animate', 'false')
    expect(await logo.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(section).toHaveAttribute('data-animate', 'false')
  })
}

test('reduced motion shows the complete logo on mobile without animations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const section = page.getByRole('region', { name: 'Скоро', exact: true })
  await section.scrollIntoViewIfNeeded()
  await expect(section.getByRole('img')).toBeVisible()
  await expect(section).toHaveAttribute('data-animate', 'false')
  expect(await section.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0)
  await expect(section.locator('.brand-logo-upcoming-side').first()).toHaveCSS('stroke-dashoffset', '0px')
  await expect(section.locator('.brand-logo-upcoming-diagonal').first()).toHaveCSS('opacity', '1')
  await expect(section.locator('.brand-logo-upcoming-fill').first()).toHaveCSS('opacity', '1')
  await expect(section.locator('.brand-logo-upcoming-glow').first()).toHaveCSS('opacity', '0')
  await expect(section.locator('.brand-logo-trail-glow').first()).toHaveCSS('fill-opacity', '0')
  await expect(section.locator('.brand-logo-root-pixels').first()).toHaveCSS('opacity', '1')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await section.screenshot({ path: 'output/home-upcoming-mobile.png' })
})
