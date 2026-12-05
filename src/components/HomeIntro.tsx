import { useEffect, useRef, useState } from 'react'
import { BrandLogo } from './BrandLogo'
import './HomeIntro.css'

type Stage = 'color' | 'expanded' | 'docking'

export function HomeIntro({ wordmark, onComplete }: { wordmark: HTMLHeadingElement | null; onComplete(): void }) {
  const logoRef = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<Stage>('color')
  const [assembled, setAssembled] = useState(false)
  const [dockTransform, setDockTransform] = useState('none')

  useEffect(() => {
    let cancelled = false
    let assemblyTimer = 0
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const expand = () => {
      if (cancelled) return
      setStage('expanded')
      assemblyTimer = window.setTimeout(() => setAssembled(true), 1_650)
    }
    const [colorAnimation] = logoRef.current?.querySelector('.brand-logo-mark')?.getAnimations() ?? []
    if (colorAnimation) void colorAnimation.finished.then(expand, expand)
    else expand()

    return () => {
      cancelled = true
      window.clearTimeout(assemblyTimer)
      document.body.style.overflow = previousOverflow
    }
  }, [])

  useEffect(() => {
    if (!assembled || !wordmark) return
    const source = logoRef.current?.getBoundingClientRect()
    const target = wordmark.querySelector('svg')?.getBoundingClientRect()
    if (!source?.width || !target?.width) { onComplete(); return }

    const x = target.left + target.width / 2 - source.left - source.width / 2
    const y = target.top + target.height / 2 - source.top - source.height / 2
    setDockTransform(`translate(${x}px, ${y}px) scale(${target.width / source.width})`)
    setStage('docking')
    const completionTimer = window.setTimeout(onComplete, 1_050)
    return () => window.clearTimeout(completionTimer)
  }, [assembled, wordmark, onComplete])

  return (
    <div className="home-intro" data-stage={stage} role="status" aria-label="Загрузка главной страницы">
      <div
        ref={logoRef}
        className="home-intro-logo-shell"
        style={{ transform: dockTransform }}
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && stage === 'docking' && event.propertyName === 'transform') onComplete()
        }}
      >
        <BrandLogo decorative variant="animated"/>
      </div>
    </div>
  )
}
