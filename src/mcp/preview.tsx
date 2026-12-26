import { audit } from './quality'
import { createRef } from 'react'
import { periodDecoration, placeNotes } from './layout'
import type { ChartCanvasHandle } from '../components/ChartCanvas'
import './preview.css'
import { createRoot } from 'react-dom/client'
import { MultiplesCanvas } from '../features/editor/ui/MultiplesCanvas'
import { ChartCanvas } from '../components/ChartCanvas'
import { parseProject } from '../features/projects/project'
import { localFontFaces } from '../core/textFonts'

// Font URLs in the editor are relative to the site, not the ChatGPT sandbox.
for (const face of localFontFaces) face.url = new URL(face.url, import.meta.url).href

export function mount(host: HTMLElement, bytes: Uint8Array, onError: () => void, fullSize = false, period?: Parameters<typeof placeNotes>[1]) {
  const { table, config } = parseProject(new TextDecoder().decode(bytes))
  const width = config.canvasWidth ?? 1000
  const height = config.canvasHeight ?? 563
  const canvas = document.createElement('div')
  canvas.style.cssText = 'transform-origin:top left;pointer-events:none'
  canvas.style.width = width + 'px'
  canvas.style.height = height + 'px'
  canvas.inert = true
  canvas.className = 'mcp-canvas'
  host.replaceChildren(canvas)
  const fit = () => {
    const scale = fullSize ? 1 : Math.min(host.clientWidth / width, 520 / height)
    canvas.style.transform = 'scale(' + scale + ')'
    canvas.style.marginLeft = (host.clientWidth - width * scale) / 2 + 'px'
    host.style.height = Math.ceil(height * scale) + 'px'
  }
  fit()
  const resize = new ResizeObserver(fit)
  resize.observe(host)
  const ref = createRef<ChartCanvasHandle>()
  const root = createRoot(canvas, { onUncaughtError: onError })
  const observer = new MutationObserver(() => {
    const shells = [...canvas.querySelectorAll('.chart-canvas-shell')]
    const expected = config.multiples?.panels.filter(Boolean).length ?? 1
    const status = shells.some(el => el.getAttribute('data-render-status') === 'error') ? 'error'
      : shells.length >= expected && shells.every(el => el.getAttribute('data-render-status') === 'settled') ? 'settled' : 'pending'
    if (status === 'error') onError()
    if (status === 'settled') {
      observer.disconnect()
      if (period && !fullSize) {
        try {
          const plot=ref.current?.getPlotBounds?.()
          const marks=ref.current?.getMarkPositions?.()
          if(!plot || !marks) throw Error('Missing chart geometry')
          // Marks use viewport coordinates. Decorations use the unscaled canvas.
          const bounds=canvas.getBoundingClientRect()
          for (const point of marks.values()) {
            point.x=(point.x-bounds.left)*width/bounds.width
            point.y=(point.y-bounds.top)*height/bounds.height
          }
          const shape=periodDecoration(config,table,period,plot,marks)
          const highlighted={...config,decorations:[shape,...(config.decorations??[])]}
          root.render(<ChartCanvas ref={ref} table={table} config={highlighted} embedded disableViewGestures/>)
        } catch {
          // Keep the option selectable if its date cannot be placed on this scale.
          onError()
        }
      }
      host.setAttribute('aria-busy', 'false')
    }
  })
  observer.observe(canvas, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-render-status'] })
  root.render(config.multiples ? <div style={{width: width+48, height: height+48, margin: -24}}>
    <MultiplesCanvas table={table} config={config} selected={null} zoom={1} disableViewGestures
      onSelect={() => {}} onAdd={() => {}}
      renderPanel={(panel,ref) => <ChartCanvas ref={ref} table={table} config={panel} embedded disableViewGestures/>}/>
  </div> : <ChartCanvas ref={ref} table={table} config={config} embedded disableViewGestures/>)
  if (fullSize) Object.assign(host, { quality: (offset:number) => audit(canvas,config,table,ref.current,offset), arrange: (period: Parameters<typeof placeNotes>[1], lines: Parameters<typeof placeNotes>[3]) => placeNotes(new TextDecoder().decode(bytes),period,ref.current!,lines) })
  return () => {
    observer.disconnect()
    resize.disconnect()
    root.unmount()
  }
}
export { balanceTitle } from './title'
