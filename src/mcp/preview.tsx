import { previewAnalysis,sizeNotes,type PanelNotes,type PanelView } from './previewAnalysis'
import { createRef } from 'react'
import type { DraftPeriod } from './editorial'
import { periodDecoration } from './layout'
import type { ChartCanvasHandle } from '../components/ChartCanvas'
import './preview.css'
import { createRoot } from 'react-dom/client'
import { MultiplesCanvas } from '../features/editor/ui/MultiplesCanvas'
import { ChartCanvas } from '../components/ChartCanvas'
import { parseProject } from '../features/projects/project'
import { localFontFaces } from '../core/textFonts'

// Font URLs in the editor are relative to the site, not the ChatGPT sandbox.
for (const face of localFontFaces) face.url = new URL(face.url, import.meta.url).href

export function mount(host: HTMLElement, bytes: Uint8Array, onError: () => void, fullSize = false, period?: DraftPeriod, panelNotes?:PanelNotes,preparing=false) {
  const source=new TextDecoder().decode(bytes)
  const { table, config } = parseProject(source)
  const views=new Map<number,PanelView>()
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
  // The paths from placeholder positions must not count as occupied space.
  const visible=(c:typeof config)=>preparing ? {...c,decorations:c.decorations?.filter(d=>!d.startAnchor)} : c
  root.render(config.multiples ? <div style={{width: width+48, height: height+48, margin: -24}}>
    <MultiplesCanvas table={table} config={config} selected={null} zoom={1} disableViewGestures
      onSelect={() => {}} onAdd={() => {}}
      renderPanel={(panel,saveRef,_,i) => {
        const notes=panelNotes?.[i]
        const resolved=notes?.length ? sizeNotes(panel,config.multiples!.panels[i]!.config,notes) : panel
        return <ChartCanvas ref={handle=>{
          saveRef(handle)
          if(handle)views.set(i,{handle,config:resolved})
          else views.delete(i)
        }} table={table} config={visible(resolved)} embedded disableViewGestures/>
      }}/>
  </div> : <ChartCanvas ref={ref} table={table} config={visible(config)} embedded disableViewGestures/>)
  if (fullSize) Object.assign(host,previewAnalysis(canvas,source,()=>ref.current,views,panelNotes))
  return () => {
    observer.disconnect()
    resize.disconnect()
    root.unmount()
  }
}
export { balanceTitle } from './title'
