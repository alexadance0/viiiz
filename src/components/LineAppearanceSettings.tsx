import { StrokeStylePicker } from './StrokeStylePicker'
import { supportsIrregularPointConnections } from '../core/chartKinds'
import { supportsPanelReference } from '../core/referenceLines'
import { SettingLabel } from './SettingHelp'
import { SettingsCheckbox } from './SettingsCheckbox'
import type { ChartConfig, ChartSeriesStyle } from '../core/types'
import { MarkerSettings } from './MarkerSettings'
import { NumberInput } from './NumberInput'
import { PointLabelSettings } from './PointLabelSettings'

export function LineAppearanceFields({ config, name, color, onChange, canRepeat = false, dateAxis = false, intervalBoundary = false, showPointLabels = true }: { showPointLabels?: boolean; canRepeat?: boolean; dateAxis?: boolean; intervalBoundary?: boolean; config: ChartConfig; name: string; color: string; onChange(values: Partial<ChartSeriesStyle>): void }) {
  const style = config.seriesStyles[name] ?? {}
  const connected = config.kind === 'connected-scatter'
  return <>
    {canRepeat && supportsPanelReference(config) && <SettingsCheckbox ariaLabel="Повторять ряд в других панелях" isSelected={style.repeatInPanels ?? false} onChange={(repeatInPanels) => onChange({ repeatInPanels })}><SettingLabel text="Добавляет этот ряд в другие совместимые панели с совместимым периодом или категориями, в том числе из других источников. Например, среднее по стране можно показать рядом с данными каждого региона. Значения и оформление берутся из исходной панели.">Повторять ряд в других панелях</SettingLabel></SettingsCheckbox>}
    <label>Пропуски в этом ряду<select value={style.missingMode ?? ''} onChange={(event) => onChange({ missingMode: (event.target.value || undefined) as ChartSeriesStyle['missingMode'] })}><option value="">Как у всего графика</option><option value="gap">Оставлять разрывы</option><option value="connect">Соединять соседние точки</option><option value="zero">Заменять нулём</option></select></label>
    {dateAxis && supportsIrregularPointConnections(config.kind) && <label>Точки между периодами<select value={style.connectIrregularPoints == null ? '' : style.connectIrregularPoints ? 'connect' : 'gap'} onChange={(event) => {
      const value = event.target.value
      onChange({ connectIrregularPoints: value === '' ? undefined : value === 'connect' })
    }}><option value="">Как у всего графика</option><option value="connect">Соединять точки</option><option value="gap">Оставлять разрывы</option></select></label>}
    {showPointLabels && config.showValues && !connected && <PointLabelSettings config={config} name={name} onChange={onChange}/>}
    <StrokeStylePicker label="Тип линии" value={style.lineType ?? (intervalBoundary ? 'dashed' : connected ? config.scatterConnectionType ?? 'solid' : 'solid')} onChange={(lineType) => onChange({ lineType })}/>
    <label>Толщина линии, px<NumberInput min="0.5" max="12" step="0.5" value={style.lineWidth ?? (intervalBoundary ? 1.25 : connected ? config.scatterConnectionWidth ?? 2 : config.kind === 'slope' ? 2.5 : 3)} onValueChange={(lineWidth) => onChange({ lineWidth })}/></label>
    {!intervalBoundary && <MarkerSettings seriesColorMode={connected ? config.scatterHollow ? 'hollow' : 'color' : undefined} value={connected ? { markerBorderWidth: config.scatterBorderWidth ?? 1, fillOpacity: config.scatterOpacity ?? .78, ...style } : style} lineColor={style.color ?? color} onChange={onChange} defaultVisible={config.kind === 'bump'} alwaysVisible={connected || config.kind === 'slope' || config.kind === 'moving-average-scatter'} defaultSize={connected ? config.scatterPointSize ?? 10 : config.kind === 'slope' ? 11 : config.kind === 'moving-average-scatter' ? 7 : 8}/>}
  </>
}

export function LineAppearanceSettings({ config, series, onChange, canRepeat = false, dateAxis = false }: { canRepeat?: boolean; dateAxis?: boolean; config: ChartConfig; series: Array<{ name: string; color: string }>; onChange(config: ChartConfig): void }) {
  const selected = series[0]
  const name = selected?.name ?? config.yField
  return <details className="settings-group line-appearance-settings"><summary>Линия и маркеры</summary><div>
    <LineAppearanceFields dateAxis={dateAxis} canRepeat={canRepeat} config={config} name={name} color={selected?.color ?? config.color} onChange={(values) => onChange({ ...config, seriesStyles: { ...config.seriesStyles, [name]: { ...config.seriesStyles[name], ...values } } })}/>
  </div></details>
}
