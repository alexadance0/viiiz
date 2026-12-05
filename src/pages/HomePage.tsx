import { useEffect, useRef, type Ref } from 'react'
import { HeroDemo } from '../components/HeroDemo'
import { BrandLogo } from '../components/BrandLogo'
import { ChartGallerySection } from '../components/ChartGallerySection'
import { ProcessSection } from '../components/ProcessSection'
import { SiteHeader } from '../components/SiteHeader'
import { SiteFooter } from '../components/SiteFooter'
import '../site.css'

export function HomePage({ showIntro, wordmarkRef }: { showIntro: boolean; wordmarkRef?: Ref<HTMLHeadingElement> }) {
  const upcomingRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const section = upcomingRef.current
    const logo = section?.querySelector('svg')
    if (showIntro || !section || !logo) return
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    let played = false
    let observer: IntersectionObserver | undefined
    const configure = () => {
      observer?.disconnect()
      section.dataset.animate = reducedMotion.matches || played ? 'false' : 'ready'
      if (reducedMotion.matches || played) return
      observer = new IntersectionObserver(([entry]) => {
        if (entry.intersectionRatio < 0.95) return
        played = true
        section.dataset.animate = 'true'
        const animations = logo.getAnimations({ subtree: true })
        void Promise.all(animations.map((animation) => animation.finished)).then(() => {
          if (upcomingRef.current === section) section.dataset.animate = 'false'
        }, () => { /* Reduced motion or unmounting may cancel the animations. */ })
        observer?.disconnect()
        observer = undefined
      }, { threshold: 0.95, rootMargin: '-64px 0px -80px 0px' })
      observer.observe(logo)
    }
    configure()
    reducedMotion.addEventListener('change', configure)
    return () => {
      observer?.disconnect()
      reducedMotion.removeEventListener('change', configure)
      delete section.dataset.animate
    }
  }, [showIntro])
  return (
    <div className="marketing-page" id="top" aria-busy={showIntro} inert={showIntro}>
      <SiteHeader />
      <main>
        <HeroDemo wordmarkRef={wordmarkRef} />
        <ProcessSection />

        <ChartGallerySection />
        <section ref={upcomingRef} className="home-upcoming" aria-labelledby="home-upcoming-title">
          <h2 id="home-upcoming-title">Скоро</h2>
          <BrandLogo variant="upcoming" />
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
