import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { ChartCanvas } from '../components/ChartCanvas'
import { MultiplesCanvas } from '../features/editor/ui/MultiplesCanvas'
import { createDefaultChartConfig } from '../entities/chart/model/defaultChartConfig'
import { applyCanvasTheme } from '../core/chartTextStyle'
import { getChartPlugin } from '../core/chartRegistry'
import type { ChartConfig, ChartKind, DataTable } from '../core/types'
import type { Multiples } from '../features/editor/model/multiples'
import '../App.css'
export { aiComputeScatterDemoTable, createAiComputeScatterDemoConfig } from '../features/editor/model/aiComputeScatterDemo'

const host = document.createElement('div')
host.id = 'settings-demo-chart'
host.style.cssText = 'position:fixed;inset:0;background:#fff;overflow:hidden'
document.body.append(host)
const root = createRoot(host)

function chartConfig(kind: ChartKind, patch: Partial<ChartConfig>): ChartConfig {
  const config = { ...createDefaultChartConfig(), ...getChartPlugin(kind).defaultConfig, kind, autoFitCanvas: false, ...patch }
  return patch.canvasTheme ? applyCanvasTheme(config, patch.canvasTheme) : config
}

export function renderDemo(table: DataTable, kind: ChartKind, patch: Partial<ChartConfig>) {
  flushSync(() => root.render(<ChartCanvas table={table} config={chartConfig(kind, patch)} embedded disableViewGestures/>))
}

type DemoPanel = { kind: ChartKind; config: Partial<ChartConfig> }
export function renderComposition(table: DataTable, patch: Partial<ChartConfig>, panels: DemoPanel[], grid: Partial<Multiples>) {
  const config = chartConfig('bar', {
    ...patch,
    multiples: {
      columns: 2, rows: Math.ceil(panels.length / 2), gap: 24,
      ...grid,
      panels: panels.map(({ kind, config }, index) => ({
        id: String(index),
        config: chartConfig(kind, { ...patch, ...config, showTitle: true, showSource: false, titleText: patch.titleText && { ...patch.titleText, size: 34 } }),
      })),
    },
  })
  flushSync(() => root.render(<MultiplesCanvas table={table} config={config} zoom={1} disableViewGestures
    selected={null} onSelect={() => undefined} onAdd={() => undefined}
    renderPanel={(panel, ref) => <ChartCanvas ref={ref} table={table} config={panel} embedded disableViewGestures/>}/>))
}
