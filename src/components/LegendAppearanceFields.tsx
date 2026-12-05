import { IconRadioGroup } from './IconRadioGroup'
import { legendMarkerOptions } from './markerShapeOptions'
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
    {showMarkers && <>
    <IconRadioGroup label="Маркер" value={value.legendMarker ?? 'auto'} options={legendMarkerOptions} onChange={(legendMarker) => onChange({ legendMarker })}/>
    <SettingsCheckbox isSelected={value.legendLabelColorByCategory ?? false} onChange={(legendLabelColorByCategory) => onChange({ legendLabelColorByCategory })}>Цвет подписей как у категорий</SettingsCheckbox></>}
  </>
}
