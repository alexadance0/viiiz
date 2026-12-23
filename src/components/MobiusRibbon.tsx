import { useEffect, useRef } from 'react'
import { createRibbon } from './mobiusGrid'

export function MobiusRibbon() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0, time = 0, last = 0, visible = false
    let draw: ((time: number) => void) | undefined
    function tick(now: number) {
      if (now - last >= 1000 / 30 - 1) {
        time += Math.min(now - last, 100) / 1000
        last = now
        draw?.(time)
      }
      frame = requestAnimationFrame(tick)
    }
    function sync() {
      cancelAnimationFrame(frame)
      if (!draw || !visible || document.hidden) return
      last = performance.now()
      draw(motion.matches ? 0 : time)
      if (!motion.matches) frame = requestAnimationFrame(tick)
    }
    const resize = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (!width || !height) return
      const ratio = Math.min(devicePixelRatio, 2)
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      draw = createRibbon(ctx, width, height)
      sync()
    })
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    resize.observe(canvas)
    intersection.observe(canvas)
    motion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      intersection.disconnect()
      motion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  return <canvas ref={ref} className="mcp-ribbon" aria-hidden="true" />
}
