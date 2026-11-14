import { SettingLabel } from './SettingHelp'
import { isMapChart } from '../features/chart-types/map/catalog'
import type { ChartConfig, SharedHeatmapAppearance } from '../core/types'
import { NumberInput, OptionalNumberInput } from './NumberInput'
import { ColorControl } from './PickerControls'
import { SettingsCheckbox } from './SettingsCheckbox'

interface Props { config: ChartConfig; onChange(config: ChartConfig): void; shared?: boolean }

export function CalendarLayoutSelect({ layout, onChange }: { layout: ChartConfig['calendarHeatmapLayout']; onChange(layout: NonNullable<ChartConfig['calendarHeatmapLayout']>): void }) {
  return <label>Раскладка календаря<select value={layout ?? 'weeks'} onChange={(event) => onChange(event.target.value as NonNullable<ChartConfig['calendarHeatmapLayout']>)}>
    <option value="weeks">Недели × дни недели</option>
    <option value="month-days">Месяцы × дни месяца</option>
    <option value="month-years">Месяцы × годы</option>
  </select></label>
}

export function HeatmapSettings({ config, onChange, shared = false }: Props) {
  const map = isMapChart(config.kind)
  const calendar = config.kind === 'calendar-heatmap'
  const layout = config.calendarHeatmapLayout ?? 'weeks'
  const showScale = config.heatmapShowScale ?? true
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const cellSettings = <>
    <label>Промежуток между ячейками, px<NumberInput min="0" max="12" value={config.heatmapCellGap ?? 1} onValueChange={(heatmapCellGap) => patch({ heatmapCellGap })}/></label>
    <small className="settings-note">Подписи внутри ячеек включаются в разделе «Подписи значений».</small>
  </>
  return <>{calendar && <details className="settings-group" open><summary>Календарь</summary><div>
    <CalendarLayoutSelect layout={layout} onChange={(calendarHeatmapLayout) => patch({ calendarHeatmapLayout })}/>
    <SettingsCheckbox isSelected={config.showXAxisLabels !== false} onChange={(showXAxisLabels) => patch({ showXAxisLabels })}>Подписи месяцев</SettingsCheckbox>
    <SettingsCheckbox isSelected={config.showYAxisLabels !== false} onChange={(showYAxisLabels) => patch({ showYAxisLabels })}>{layout === 'month-years' ? 'Подписи годов' : layout === 'month-days' ? 'Подписи дней месяца' : 'Подписи дней недели'}</SettingsCheckbox>
    {cellSettings}
  </div></details>}<details className="settings-group" open><summary>Цветовая шкала</summary><div>
    {shared ? <small>Цвета и диапазон задаются в разделе «Легенда композиции».</small> : <>
      <SettingsCheckbox isSelected={showScale} onChange={(heatmapShowScale) => patch({ heatmapShowScale })}>Показывать цветовую шкалу</SettingsCheckbox>
      <HeatmapScaleFields config={config} patch={patch}/>
      {showScale && <label>Положение шкалы<select value={config.heatmapScalePosition ?? 'right'} onChange={(event) => patch({ heatmapScalePosition: event.target.value as ChartConfig['heatmapScalePosition'] })}><option value="right">Справа</option><option value="left">Слева</option><option value="top">Сверху</option><option value="bottom">Снизу</option></select></label>}
    </>}
  </div></details>{(!shared || !map && !calendar) && <details className="settings-group"><summary>{map ? 'Территории без данных' : calendar ? layout === 'month-years' ? 'Месяцы без данных' : 'Дни без данных' : 'Ряды и пропуски'}</summary><div>
    {!map && !calendar && <><label>Сортировка рядов<select value={config.heatmapRowSort ?? 'none'} onChange={(event) => patch({ heatmapRowSort: event.target.value as ChartConfig['heatmapRowSort'] })}><option value="none">Исходный порядок</option><option value="average">По среднему</option><option value="min">По минимуму</option><option value="max">По максимуму</option><option value="last">По последнему значению</option></select></label>
    {(config.heatmapRowSort ?? 'none') !== 'none' && <label>Направление<select value={config.heatmapRowSortDirection ?? 'descending'} onChange={(event) => patch({ heatmapRowSortDirection: event.target.value as ChartConfig['heatmapRowSortDirection'] })}><option value="descending">От большего к меньшему</option><option value="ascending">От меньшего к большему</option></select></label>}
    {cellSettings}
    </>}{!shared && <HeatmapMissingFields config={config} patch={patch}/>}
  </div></details>}</>
}

interface ScaleFieldsProps { config: SharedHeatmapAppearance; patch(values: Partial<SharedHeatmapAppearance>): void }

export function HeatmapScaleFields({ config, patch }: ScaleFieldsProps) {
  const mode = config.heatmapScaleMode ?? 'diverging'
  return <>
    <label><SettingLabel clip="heatmap-scale" text="Последовательная шкала показывает переход от меньшего к большему. Расходящаяся выделяет значения по обе стороны середины. Логарифмическая помогает различать малые значения при большом разбросе.">Тип шкалы</SettingLabel><select aria-label="Тип шкалы" value={mode} onChange={(event) => patch({ heatmapScaleMode: event.target.value as ChartConfig['heatmapScaleMode'] })}><option value="diverging">Расходящаяся — ниже / середина / выше</option><option value="sequential">Последовательная — от меньшего к большему</option><option value="logarithmic">Логарифмическая (с нулём)</option></select></label>
    <label>{mode === 'diverging' ? 'Значения ниже середины' : 'Минимальные значения'}<ColorControl value={config.heatmapLowColor ?? '#2c6aa8'} onChange={(heatmapLowColor) => patch({ heatmapLowColor })}/></label>
    {mode !== 'sequential' && <label>Цвет середины<ColorControl value={config.heatmapMidColor ?? '#f5f5f2'} onChange={(heatmapMidColor) => patch({ heatmapMidColor })}/></label>}
    {mode === 'diverging' && <label>Среднее значение шкалы<NumberInput value={config.heatmapMidpoint ?? 0} onValueChange={(heatmapMidpoint) => patch({ heatmapMidpoint })}/></label>}
    <label>{mode === 'diverging' ? 'Значения выше середины' : 'Максимальные значения'}<ColorControl value={config.heatmapHighColor ?? '#c83e4d'} onChange={(heatmapHighColor) => patch({ heatmapHighColor })}/></label>
    <div className="fred-grid"><label>Нижняя граница<OptionalNumberInput value={config.heatmapScaleMin} onValueChange={(heatmapScaleMin) => patch({ heatmapScaleMin })}/></label><label>Верхняя граница<OptionalNumberInput value={config.heatmapScaleMax} onValueChange={(heatmapScaleMax) => patch({ heatmapScaleMax })}/></label></div>
    <small className="settings-note">Пустые границы рассчитываются автоматически по данным.</small>
  </>
}

export function HeatmapMissingFields({ config, patch }: ScaleFieldsProps) {
  return <><label>Цвет пропущенных значений<ColorControl value={config.heatmapMissingColor ?? '#e8e7eb'} onChange={(heatmapMissingColor) => patch({ heatmapMissingColor })}/></label>
    <label>Подпись пропуска<input value={config.heatmapMissingLabel ?? '—'} maxLength={12} onChange={(event) => patch({ heatmapMissingLabel: event.target.value })}/></label>
  </>
}
