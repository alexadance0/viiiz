import { SeriesColorSettings } from './SeriesColorSettings'
import type { ChartConfig, DataTable } from '../core/types'
import { sourceFieldLabel } from '../core/dataSources'
import { getSeriesColor } from '../core/seriesColor'
import { configuredIntervalGroups } from '../features/chart-types/interval/compiler'
import { LineAppearanceFields } from './LineAppearanceSettings'
import { ColorControl } from './PickerControls'
import { SettingsCheckbox } from './SettingsCheckbox'
import { SeriesOrderList } from './SeriesOrderList'
import './IntervalSettings.css'

interface Props { config: ChartConfig; patch(values: Partial<ChartConfig>): void }
type Group = NonNullable<ChartConfig['intervalGroups']>[number]
const roles = [['main', 'Основная линия'], ['upper', 'Верхняя граница'], ['lower', 'Нижняя граница']] as const
const rangeColorIndex = (role: typeof roles[number][0]) => role === 'upper' ? 1 : 0
const groupTitle = (group: Group, index: number) => group.main || `Ряд ${index + 1}`

export function IntervalLayoutSettings({ config, table, dateAxis, series, selectedSeriesName, onSelectSeries, patch }: Props & { table: DataTable; dateAxis: boolean; series: Array<{ name: string; color: string }>; selectedSeriesName?: string; onSelectSeries?(name?: string): void }) {
  const confidence = config.kind === 'confidence-line'
  const groups = confidence ? configuredIntervalGroups(config) : []
  const colors = new Map(series.map(({ name, color }) => [name, color]))
  const colorFor = (field: string, fallback: string) => config.seriesStyles[field]?.color ?? colors.get(field) ?? fallback
  const rows = confidence
    ? groups.flatMap((group, index) => {
      const mainName = sourceFieldLabel(table, group.main)
      const mainColor = colorFor(group.main, getSeriesColor(config, group.main, index))
      return roles.flatMap(([role, label]) => {
        const field = group[role]
        if (!field || role !== 'main' && !group.showBounds) return []
        const boundary = role !== 'main'
        return [{
          name: `${index}:${role}`, field, boundary, groupIndex: index,
          label: boundary ? label : mainName,
          description: boundary ? sourceFieldLabel(table, field) : undefined,
          color: colorFor(field, mainColor),
        }]
      })
    })
    : roles.slice(1).map(([role, label]) => {
      const field = (role === 'lower' ? config.rangeLowerField : config.rangeUpperField) ?? ''
      return { name: role, label, field, boundary: false, groupIndex: -1, description: field ? sourceFieldLabel(table, field) : undefined, color: colorFor(field, getSeriesColor(config, field, rangeColorIndex(role))) }
    })
  const rowsByName = new Map(rows.map((row) => [row.name, row]))

  return <details className="settings-group series-settings line-variant-settings interval-layout-settings line-appearance-settings"><summary>Линия и маркеры</summary><div>
    <SeriesOrderList series={rows} selected={rows.find((row) => row.field === selectedSeriesName)?.name}
      onSelect={({ name }) => { const field = rowsByName.get(name)?.field; onSelectSeries?.(selectedSeriesName === field ? undefined : field) }}
      renderDetails={({ name, color }) => {
        const row = rowsByName.get(name)
        if (!row?.field) return null
        const { field, boundary, groupIndex } = row
        const updateStyle = (values: Partial<ChartConfig['seriesStyles'][string]>) => patch({
          seriesStyles: { ...config.seriesStyles, [field]: { ...config.seriesStyles[field], ...values } },
        })
        return <section className="settings-group inline-series-editor">
          <h3 className="sr-only">{row.label}{row.description && ` · ${row.description}`}</h3>
          <button type="button" hidden data-settings-search-open onClick={() => onSelectSeries?.(field)}/>
          <div>
            <SeriesColorSettings config={config} name={field} color={color} onChange={updateStyle}/>
            <LineAppearanceFields intervalBoundary={boundary} dateAxis={dateAxis} showPointLabels={false} config={config} name={field} color={color} onChange={updateStyle}/>
            {groupIndex >= 0 && !boundary && <SettingsCheckbox isSelected={groups[groupIndex].showBounds ?? false} onChange={(showBounds) => patch({
              intervalGroups: groups.map((group, index) => index === groupIndex ? { ...group, showBounds } : group),
            })}>Показывать линии границ</SettingsCheckbox>}
          </div>
        </section>
      }}/>
    {config.kind === 'step-range-line' && <label>Переход между значениями<select value={config.stepPosition ?? 'end'} onChange={(event) => patch({ stepPosition: event.target.value as ChartConfig['stepPosition'] })}><option value="end">После значения</option><option value="start">До значения</option></select></label>}
  </div></details>
}

export function IntervalLabelFields({ config, patch }: Props) {
  const confidence = config.kind === 'confidence-line'
  const main = config.intervalShowMainValues ?? config.showValues
  const bounds = config.intervalShowBoundValues ?? config.showValues
  const groups = configuredIntervalGroups(config)
  return <>
    {confidence && <fieldset><legend>Основная линия</legend>
      <SettingsCheckbox isSelected={main} onChange={(intervalShowMainValues) => patch({ showValues: intervalShowMainValues || bounds, intervalShowMainValues, intervalShowBoundValues: bounds })}>Показывать значения основной линии</SettingsCheckbox>
    </fieldset>}
    <fieldset><legend>Границы</legend>
      <SettingsCheckbox isSelected={bounds} onChange={(intervalShowBoundValues) => patch({ showValues: confidence && main || intervalShowBoundValues, intervalShowMainValues: confidence ? main : config.intervalShowMainValues, intervalShowBoundValues })}>Показывать значения границ</SettingsCheckbox>
      {confidence && !groups.some((group) => group.showBounds) && <small>Включите линии границ в разделе «Линия и маркеры», чтобы показать их значения.</small>}
    </fieldset>
  </>
}

export function IntervalBoundaryLegendFields({ config, patch }: Props) {
  const groups = configuredIntervalGroups(config)
  return groups.map((group, index) => group.showBounds && <SettingsCheckbox key={index}
    isSelected={group.showBoundNames ?? true} onChange={(showBoundNames) => patch({ intervalGroups: groups.map((item, i) => i === index ? { ...item, showBoundNames } : item) })}>
    Названия границ · {groupTitle(group, index)}
  </SettingsCheckbox>)
}

export function IntervalColorFields({ config, patch, swatches }: Props & { swatches: string[] }) {
  const confidence = config.kind === 'confidence-line'
  return <>
    <fieldset><legend>Заливка</legend>
      <label>Цвет заливки<select aria-label="Цвет заливки" value={config.intervalFillMode ?? 'by-bound'} onChange={(event) => patch({ intervalFillMode: event.target.value as ChartConfig['intervalFillMode'] })}>
        <option value="by-bound">{confidence ? 'По основной линии' : 'По верхней линии'}</option><option value="custom">Один выбранный цвет</option>
      </select></label>
      {config.intervalFillMode === 'custom' && <label>Свой цвет заливки<ColorControl value={config.intervalFillColor ?? config.color} title="Цвет заливки интервала" swatches={swatches} onChange={(intervalFillColor) => patch({ intervalFillColor })}/></label>}
    </fieldset>
  </>
}
