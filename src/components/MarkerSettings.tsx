import { IconRadioGroup } from './IconRadioGroup'
import { markerShapeOptions } from './markerShapeOptions'
import { PercentControl } from './PercentControl'
import type { MarkerStyle } from '../core/types'
import { NumberInput } from './NumberInput'
import { ColorControl } from './PickerControls'
import { SettingsCheckbox } from './SettingsCheckbox'

interface Props {
  value: MarkerStyle & { fillOpacity?: number }
  lineColor: string
  onChange(values: Partial<MarkerStyle & { fillOpacity?: number }>): void
  individual?: boolean
  alwaysVisible?: boolean
  defaultSize?: number
  defaultVisible?: boolean
  defaultBorderWidth?: number
  showSize?: boolean
  seriesColorMode?: 'color' | 'hollow'
}

export function MarkerSettings({ value, lineColor, onChange, individual = false, alwaysVisible = false, defaultSize = 8, defaultVisible = false, defaultBorderWidth = 2, showSize = true, seriesColorMode }: Props) {
  const shown = alwaysVisible || (value.showMarker ?? defaultVisible)
  const fill = value.markerFill ?? (alwaysVisible ? lineColor : '#ffffff')
  const border = value.markerBorder ?? lineColor
  const seriesColorField = (key: 'markerFill' | 'markerBorder', label: string, inheritedLabel: string) => {
    const customColor = value[key]
    return <>
      <label>{label}<select value={customColor == null ? 'series' : 'custom'} onChange={(event) => onChange({ [key]: event.target.value === 'custom' ? lineColor : undefined })}>
        <option value="series">{inheritedLabel}</option>
        <option value="custom">Свой цвет</option>
      </select></label>
      {customColor != null && <label>{`Цвет ${key === 'markerFill' ? 'заливки' : 'обводки'}`}<ColorControl title={key === 'markerFill' ? 'Цвет заливки' : 'Цвет обводки'} value={customColor} onChange={(color) => onChange({ [key]: color })}/></label>}
    </>
  }
  return <div className="marker-settings">
    {!alwaysVisible && <SettingsCheckbox isSelected={shown} onChange={(showMarker) => onChange({ showMarker })}>{individual ? 'Показывать маркер' : 'Показывать маркеры'}</SettingsCheckbox>}
    {shown && <>
      <IconRadioGroup label="Форма" value={value.markerShape ?? 'circle'} options={markerShapeOptions} onChange={(markerShape) => onChange({ markerShape })}/>
      {showSize && <label>Размер, px<NumberInput min="2" max="80" value={value.markerSize ?? defaultSize} onValueChange={(markerSize) => onChange({ markerSize })}/></label>}
      {seriesColorMode ? <>
        {seriesColorField('markerFill', 'Заливка', seriesColorMode === 'hollow' ? 'Без заливки (для всех рядов)' : 'Цвет ряда')}
        {seriesColorField('markerBorder', 'Обводка', 'Цвет ряда')}
      </> : <>
        <label>Заливка<ColorControl value={fill} onChange={(markerFill) => onChange({ markerFill })}/></label>
        <label>Рамка<ColorControl value={border} onChange={(markerBorder) => onChange({ markerBorder })}/></label>
      </>}
      <label>Толщина рамки, px<NumberInput min="0" max="10" step="0.5" value={value.markerBorderWidth ?? defaultBorderWidth} onValueChange={(markerBorderWidth) => onChange({ markerBorderWidth })}/></label>
      <PercentControl label="Непрозрачность, %" min={5} max={100} value={Math.round((value.fillOpacity ?? 1) * 1000) / 10} onValueChange={(fillOpacity) => onChange({ fillOpacity: fillOpacity / 100 })}/>
    </>}
  </div>
}
