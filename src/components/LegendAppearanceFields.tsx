import type { ChartConfig } from '../core/types'
import { SettingsCheckbox } from './SettingsCheckbox'

type Appearance = Pick<ChartConfig, 'legendPosition' | 'legendMarker' | 'legendLabelColorByCategory'>

export function LegendAppearanceFields({ value, sidePositions = true, showMarkers = true, onChange }: {
  value: Appearance
  sidePositions?: boolean
  showMarkers?: boolean
  onChange(values: Partial<Appearance>): void
}) {
  return <>
    <label>Расположение<select value={value.legendPosition ?? 'top'} onChange={(event) => onChange({ legendPosition: event.target.value as ChartConfig['legendPosition'] })}>
      <option value="top">Сверху</option><option value="bottom">Снизу</option>
      {sidePositions && <><option value="left">Слева</option><option value="right">Справа</option></>}
    </select></label>
    {showMarkers && <><label>Маркер<select value={value.legendMarker ?? 'auto'} onChange={(event) => onChange({ legendMarker: event.target.value as ChartConfig['legendMarker'] })}>
      <option value="auto">По типу графика</option><option value="circle">Круг</option><option value="square">Квадрат</option>
      <option value="line">Линия</option><option value="diamond">Ромб</option><option value="triangle">Треугольник</option>
    </select></label>
    <SettingsCheckbox isSelected={value.legendLabelColorByCategory ?? false} onChange={(legendLabelColorByCategory) => onChange({ legendLabelColorByCategory })}>Цвет подписей как у категорий</SettingsCheckbox></>}
  </>
}
