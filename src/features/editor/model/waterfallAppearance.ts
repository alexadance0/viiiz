import type { ChartConfig, DataTable } from '../../../core/types'
import { compileNativeWaterfallScene } from '../../chart-types/waterfall/compiler'

type Role = 'waterfallStartColor' | 'waterfallIncreaseColor' | 'waterfallDecreaseColor' | 'waterfallTotalColor'
export function setWaterfallRoleColor(table: DataTable | undefined, config: ChartConfig, role: Role, color: string): ChartConfig {
  const elementStyles = { ...config.elementStyles }
  if (table) compileNativeWaterfallScene(table, config).plot.marks.forEach((mark, index) => {
    const matches = role === 'waterfallStartColor' ? index === 0 : role === 'waterfallTotalColor' ? mark.total : !mark.total && index > 0 && (role === 'waterfallIncreaseColor' ? (mark.value ?? 0) >= 0 : (mark.value ?? 0) < 0)
    const previous = elementStyles[mark.legacyKey]
    if (matches && previous?.color) elementStyles[mark.legacyKey] = { ...previous, color: undefined, ...(previous.borderColor === previous.color ? { borderColor: undefined } : {}) }
  })
  return { ...config, [role]: color, elementStyles }
}
