import type { ChartConfig } from '../core/types'

interface Props { config: ChartConfig; patch(values: Partial<ChartConfig>): void }

export function MarimekkoOrientationField({ config, patch }: Props) {
  return <label>Ориентация Mekko<select aria-label="Ориентация Mekko" value={config.barOrientation ?? 'vertical'} onChange={(event) => {
    const barOrientation = event.target.value as ChartConfig['barOrientation']
    patch({ barOrientation, showHorizontalGrid: barOrientation === 'vertical', showVerticalGrid: barOrientation === 'horizontal' })
  }}><option value="vertical">Вертикальная</option><option value="horizontal">Горизонтальная</option></select></label>
}

export function MarimekkoLayoutSettings({ config, patch }: Props) {
  return <details className="settings-group marimekko-layout-settings">
    <summary>Компоновка</summary>
    <div>
      <MarimekkoOrientationField config={config} patch={patch}/>
    </div>
  </details>
}
