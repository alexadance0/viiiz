import { createRoot } from 'react-dom/client'
import { ChartCanvas, type ChartCanvasHandle } from '../../components/ChartCanvas'
import { createChartThumbnail } from '../chart-export/chartExport'
import { MultiplesCanvas } from '../editor/ui/MultiplesCanvas'
import type { EditorProject } from './project'
import { tableForSelection } from '../../core/dataSelection'

export async function renderProjectThumbnail({ table: source, dataSelection, config, multiplesMode }: EditorProject, signal: AbortSignal) {
  signal.throwIfAborted()
  const table = tableForSelection(source, dataSelection)
  const grid = multiplesMode ? config.multiples : undefined
  const panelCount = grid ? grid.panels.filter(Boolean).length : 1
  if (!panelCount) return undefined

  const host = document.createElement('div')
  host.inert = true
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:320px;height:200px;visibility:hidden;pointer-events:none'
  document.body.append(host)
  const root = createRoot(host)
  const handle = { current: null as ChartCanvasHandle | null }
  const panels = grid?.panels ?? []
  try {
    root.render(grid
      ? <MultiplesCanvas ref={handle} table={table} config={config} selected={null} zoom={1} disableViewGestures
          onSelect={() => {}} onAdd={() => {}} renderPanel={(panelConfig, ref) =>
            <ChartCanvas ref={ref} table={table} config={panelConfig} embedded disableViewGestures/>}/>
      : <ChartCanvas ref={handle} table={table} config={config} disableViewGestures/>)
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: unknown) => {
        observer.disconnect()
        window.clearTimeout(timeout)
        signal.removeEventListener('abort', abort)
        if (error) reject(error); else resolve()
      }
      const abort = () => finish(signal.reason)
      const observer = new MutationObserver(() => {
        const charts = [...host.querySelectorAll('.chart-canvas-shell')]
        if (charts.some((chart) => chart.getAttribute('data-render-status') === 'error')) {
          finish(new Error('Не удалось отрисовать график для миниатюры'))
        } else if (charts.length === panelCount && charts.every((chart) => chart.getAttribute('data-render-status') === 'settled')) {
          finish()
        }
      })
      const timeout = window.setTimeout(() => finish(new Error('Не удалось дождаться отрисовки миниатюры')), 15_000)
      signal.addEventListener('abort', abort, { once: true })
      observer.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-render-status'] })
    })
    signal.throwIfAborted()
    if (!handle.current) return undefined
    const svg = await handle.current.getSvg()
    signal.throwIfAborted()
    const customFonts = [...(config.customFonts ?? []), ...panels.flatMap((panel) => panel?.config.customFonts ?? [])]
    return await createChartThumbnail(svg, { ...config, customFonts })
  } finally {
    root.unmount()
    host.remove()
  }
}
