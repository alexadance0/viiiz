import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { SettingsCheckbox } from './SettingsCheckbox'
import './LegendSettings.css'

interface Props {
  name: string
  label?: string
  color?: string
  visible: boolean
  onVisibleChange(visible: boolean): void
  children: ReactNode
}

export function LegendSeriesRow({ name, label = name, color, visible, onVisibleChange, children }: Props) {
  return <div className={`series-label-card legend-series-row${visible ? '' : ' disabled'}`}>
    <SettingsCheckbox className="series-label-toggle" ariaLabel={label} isSelected={visible} onChange={onVisibleChange}>
      {null}
    </SettingsCheckbox>
    <details className="legend-series-details">
      <summary aria-label={`Настройки подписи · ${name}`}>
        {color && <span className="legend-item-swatch" style={{ backgroundColor: color }} aria-hidden="true"/>}
        <strong>{label}</strong>
        <ChevronDown size={16} aria-hidden="true"/>
      </summary>
      <div className="legend-series-fields">{children}</div>
    </details>
  </div>
}
