import { createRoot } from 'react-dom/client'
import { ChartCanvas } from '../components/ChartCanvas'
import { parseProject } from '../features/projects/project'
import { localFontFaces } from '../core/textFonts'

// Font URLs in the editor are relative to the site, not the ChatGPT sandbox.
for (const face of localFontFaces) face.url = new URL(face.url, import.meta.url).href

export function mount(host: HTMLElement, bytes: Uint8Array, onError: () => void) {
  const { table, config } = parseProject(new TextDecoder().decode(bytes))
  const width = config.canvasWidth ?? 1000
  const height = config.canvasHeight ?? 563
  const canvas = document.createElement('div')
  canvas.style.cssText = 'transform-origin:top left;pointer-events:none'
  canvas.style.width = width + 'px'
  canvas.style.height = height + 'px'
  canvas.inert = true
  host.replaceChildren(canvas)
  const fit = () => {
    const scale = Math.min(host.clientWidth / width, 520 / height)
    canvas.style.transform = 'scale(' + scale + ')'
    canvas.style.marginLeft = (host.clientWidth - width * scale) / 2 + 'px'
    host.style.height = Math.ceil(height * scale) + 'px'
  }
  fit()
  const resize = new ResizeObserver(fit)
  resize.observe(host)
  const root = createRoot(canvas, { onUncaughtError: onError })
  const observer = new MutationObserver(() => {
    const status = canvas.querySelector('.chart-canvas-shell')?.getAttribute('data-render-status')
    if (status === 'error') onError()
    if (status === 'settled') {
      observer.disconnect()
      host.setAttribute('aria-busy', 'false')
    }
  })
  observer.observe(canvas, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-render-status'] })
  root.render(<ChartCanvas table={table} config={config} embedded disableViewGestures/>)
  return () => {
    observer.disconnect()
    resize.disconnect()
    root.unmount()
  }
}
