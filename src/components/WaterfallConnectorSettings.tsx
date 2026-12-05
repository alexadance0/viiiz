import { StrokeStylePicker } from './StrokeStylePicker'
import type { ChartConfig } from '../core/types'
import { SettingsCheckbox } from './SettingsCheckbox'
import { NumberInput } from './NumberInput'
import { PercentControl } from './PercentControl'
import { ColorControl } from './PickerControls'

export function WaterfallConnectorSettings({ config, swatches, onChange }: { config: ChartConfig; swatches?: string[]; onChange(values: Partial<ChartConfig>): void }) {
  return <>
    <SettingsCheckbox isSelected={config.waterfallShowConnectors ?? true} onChange={(waterfallShowConnectors) => onChange({ waterfallShowConnectors })}>Показывать соединители</SettingsCheckbox>
    {(config.waterfallShowConnectors ?? true) && <>
      <StrokeStylePicker label="Тип линии соединителя" value={config.waterfallConnectorType ?? 'dashed'} onChange={(waterfallConnectorType) => onChange({ waterfallConnectorType })}/>
      <div className="stroke-style-row">
        <label>Толщина, px<NumberInput min={.5} max={12} step={.5} value={config.waterfallConnectorWidth ?? 1} onValueChange={(waterfallConnectorWidth) => onChange({ waterfallConnectorWidth })}/></label>
        <label>Цвет соединителя<ColorControl title="Цвет соединителя" value={config.waterfallConnectorColor ?? '#8a8791'} swatches={swatches} onChange={(waterfallConnectorColor) => onChange({ waterfallConnectorColor })}/></label>
      </div>
      <PercentControl label="Непрозрачность, %" min={0} max={100} value={(config.waterfallConnectorOpacity ?? 1) * 100} onValueChange={(value) => onChange({ waterfallConnectorOpacity: value / 100 })}/>
    </>}
  </>
}
