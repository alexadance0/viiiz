import type { ChartConfig, ChartSeriesStyle } from '../core/types'
import { NumberInput } from './NumberInput'
import { SettingsCheckbox } from './SettingsCheckbox'

export function PointLabelSettings({ config, name, onChange }: { config: ChartConfig; name?: string; onChange(values: Partial<ChartConfig> & Partial<ChartSeriesStyle>): void }) {
  const style = name ? config.seriesStyles[name] : undefined
  const mode = style?.valueLabelMode ?? config.valueLabelMode ?? 'auto'
  return <>
    <label>Какие точки подписывать<select aria-label={name ? `Подписи ряда ${name}` : 'Какие точки подписывать'} value={name ? style?.valueLabelMode ?? '' : mode} onChange={(event) => onChange({ valueLabelMode: (event.target.value || undefined) as ChartConfig['valueLabelMode'] })}>
      {name && <option value="">Как у всего графика</option>}<option value="auto">Характерные точки</option><option value="all">Все точки</option><option value="ends">Крайние значения</option>{name && <option value="none">Без подписей</option>}
    </select></label>
    {mode === 'auto' && <label>Подписей на ряд<NumberInput min="1" max="50" value={style?.valueLabelCount ?? config.valueLabelCount ?? Math.max(1, Math.floor((config.canvasWidth ?? 1000) / 150))} onValueChange={(valueLabelCount) => onChange({ valueLabelCount })}/></label>}
    {mode === 'ends' && <label>Крайние значения<select value={style?.valueLabelEnds ?? (config.valueLabelEnds === 'none' ? 'both' : config.valueLabelEnds ?? 'both')} onChange={(event) => onChange({ valueLabelEnds: event.target.value as ChartConfig['valueLabelEnds'] })}><option value="both">Первое и последнее</option><option value="first">Только первое</option><option value="last">Только последнее</option></select></label>}
    <SettingsCheckbox isSelected={style?.showValueLabelMarkers ?? config.showValueLabelMarkers ?? true} onChange={(showValueLabelMarkers) => onChange({ showValueLabelMarkers })}>Маркеры у подписанных точек</SettingsCheckbox>
  </>
}
