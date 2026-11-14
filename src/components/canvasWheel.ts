export interface CanvasView { zoom: number; x: number; y: number }

/** Shared trackpad behaviour for a single chart and the whole composition. */
export function bindCanvasWheel(target: HTMLElement, read: () => CanvasView, update: (view: CanvasView) => void) {
  const wheel = (event: WheelEvent) => {
    const active = document.activeElement
    if (active instanceof HTMLElement && (active.matches('input, textarea, select') || active.isContentEditable)
      || event.target instanceof Element && event.target.closest('.canvas-floating-menu')) return
    event.preventDefault(); event.stopPropagation()
    if (Math.abs(event.deltaX) <= .5 && Math.abs(event.deltaY) <= .5) return
    const current = read()
    if (!event.ctrlKey && !event.metaKey) {
      update({ ...current, x: current.x - event.deltaX, y: current.y - event.deltaY })
      return
    }
    const sensitivity = event.ctrlKey && !event.metaKey && /Mac|iPod|iPhone|iPad/.test(navigator.platform || '') ? .012 : .0012
    const zoom = Math.min(5, Math.max(.1, Math.round(current.zoom * Math.exp(-event.deltaY * sensitivity) * 100) / 100))
    if (zoom === current.zoom) return
    const bounds = target.getBoundingClientRect()
    const x = event.clientX - bounds.left - bounds.width / 2, y = event.clientY - bounds.top - bounds.height / 2
    const ratio = zoom / current.zoom
    update({ zoom, x: x - (x - current.x) * ratio, y: y - (y - current.y) * ratio })
    window.dispatchEvent(new CustomEvent('canvas-view-zoom', { detail: zoom }))
  }
  target.addEventListener('wheel', wheel, { passive: false, capture: true })
  return () => target.removeEventListener('wheel', wheel, true)
}
