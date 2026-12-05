import { wrapMeasuredText } from '../../../core/textMetrics'
import type { NativeDualAxisScene } from '../../../entities/chart/model/ChartScene'

export function dualAxisTitlePlan(scene: NativeDualAxisScene, availableWidth: number) {
  const width = Math.max(20, (availableWidth - 24) / 2)
  const items = scene.plot.layers.flatMap((layer, index) => {
    const title = layer.plot.valueAxis.title
    if (!title?.visible || !title.text.trim()) return []
    const wrapped = wrapMeasuredText(title.text, title.style.size, width, title.style.fontFamily, title.style.weight, true)
    return [{ index, text: wrapped.text, style: title.style, height: wrapped.lines * Math.round(title.style.size * title.style.lineHeight / 100), gap: title.gap }]
  })
  return { items, height: Math.max(0, ...items.map((item) => item.height)), gap: Math.max(0, ...items.map((item) => item.gap)) }
}
