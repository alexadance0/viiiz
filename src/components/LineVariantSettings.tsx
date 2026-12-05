import { StrokeStylePicker } from './StrokeStylePicker'
import type { ReactNode } from 'react'
import { SettingLabel } from './SettingHelp'
import { PercentControl } from './PercentControl'
import { isPairedComparisonChart } from '../core/chartKinds'
import type { ChartConfig, DataTable } from '../core/types'
import { NumberInput } from './NumberInput'
import { normalizeMovingAverageWindow } from '../features/chart-types/smoothing/movingAverage'
import { ColorControl } from './PickerControls'
import { SettingsCheckbox } from './SettingsCheckbox'
import { IntervalLayoutSettings } from './IntervalSettings'
import { isNativeIntervalKind } from '../features/chart-types/interval/compiler'

interface Props { config: ChartConfig; series: Array<{ name: string; color: string }>; table: DataTable; xKind: 'date' | 'number' | 'other'; onChange(config: ChartConfig): void; selectedSeriesName?: string; onSelectSeries?(name?: string): void; renderStreamRows?(manual: boolean): ReactNode }

export function AreaMissingField({ config, patch }: { config: ChartConfig; patch(values: Partial<ChartConfig>): void }) {
  return <label>Пропуски в области<select aria-label="Пропуски в области" value={config.missingMode} onChange={(event) => patch({ missingMode: event.target.value as ChartConfig['missingMode'] })}>
    <option value="gap">Оставлять разрывы</option>
    <option value="zero">Заменять нулём</option>
    <option value="connect">Соединять соседние значения</option>
  </select></label>
}

export function SeasonalColorFields({ config, table, patch }: Pick<Props, 'config' | 'table'> & { patch(values: Partial<ChartConfig>): void }) {
  const years = [...new Set(table.rows.flatMap((row) => {
    const date = row[config.xField]
    return date instanceof Date ? [String(date.getFullYear())] : []
  }))].sort()
  const accents = config.seasonalAccentYears ?? []
  const toggleYear = (year: string) => patch({ seasonalAccentYears: accents.includes(year) ? accents.filter((item) => item !== year) : [...accents, year] })
  return <>
    <fieldset className="seasonal-accent-settings">
      <legend>Акцентные годы</legend>
      {years.map((year) => <SettingsCheckbox key={year} isSelected={accents.includes(year)} onChange={() => toggleYear(year)}>{year}</SettingsCheckbox>)}
    </fieldset>
    <fieldset><legend>Остальные годы</legend>
      <label>Цвет остальных лет<ColorControl value={config.seasonalMutedColor ?? '#d9d7df'} onChange={(seasonalMutedColor) => patch({ seasonalMutedColor })}/></label>
    </fieldset>
  </>
}

export function SeasonalLineOpacity({ config, patch }: ComparisonFieldsProps) {
  return <fieldset><legend>Остальные годы</legend>
    <PercentControl label="Непрозрачность остальных лет, %" min={10} max={100} value={Math.round((config.seasonalMutedOpacity ?? .45) * 1000) / 10} onValueChange={(value) => patch({ seasonalMutedOpacity: value / 100 })}/>
  </fieldset>
}

export function LineVariantSettings({ config, series, table, xKind, onChange, renderStreamRows, selectedSeriesName, onSelectSeries }: Props) {
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  if (config.kind === 'stream-graph') {
    const order = config.seriesOrder?.length ? 'data' : config.streamOrder ?? 'inside-out'
    return <>
    <details className="settings-group line-variant-settings stream-layout-settings" open><summary>Компоновка</summary><div>
      <fieldset><legend>Форма потоков</legend>
        <label><SettingLabel clip="stream-baseline" text="Центрированный режим делит общую толщину лент пополам. «Минимум колебаний» смещает ленты, чтобы их границы меньше изгибались.">Базовая линия</SettingLabel><select aria-label="Базовая линия" value={config.streamBaseline ?? 'centered'} onChange={(event) => patch({ streamBaseline: event.target.value as ChartConfig['streamBaseline'] })}><option value="centered">Симметрично относительно центра</option><option value="wiggle">Минимум колебаний</option></select></label>
        <SettingsCheckbox isSelected={config.streamSmooth ?? true} onChange={(streamSmooth) => patch({ streamSmooth })}>Плавные границы потоков</SettingsCheckbox>
      </fieldset>
      <AreaMissingField config={config} patch={patch}/>
    </div></details>
    <details className="settings-group series-settings stream-series-settings"><summary>Ряды данных</summary><div>
      <label><SettingLabel clip="stream-order" text="В ручном режиме порядок можно менять стрелками или перетаскиванием. «От центра к краям» автоматически распределяет потоки вокруг середины.">Порядок потоков</SettingLabel><select aria-label="Порядок потоков" value={order} onChange={(event) => patch({ streamOrder: event.target.value as ChartConfig['streamOrder'], ...(event.target.value === 'inside-out' ? { seriesOrder: [] } : {}) })}><option value="inside-out">От центра к краям</option><option value="data">Вручную</option></select></label>
      {renderStreamRows?.(order === 'data')}
    </div></details>
    </>
  }
  if (config.kind === 'moving-average-line' || config.kind === 'moving-average-scatter') return <>
    <details className="settings-group moving-average-calculation-settings"><summary>Расчёт среднего</summary><div>
      <label><SettingLabel clip="moving-average" text="Среднее берётся по последним N наблюдениям. Длинное окно сглаживает краткие скачки, но медленнее реагирует на новые изменения.">Период сглаживания</SettingLabel><NumberInput aria-label="Период сглаживания" min="2" max="365" value={config.movingAverageWindow ?? 12} onValueChange={(movingAverageWindow) => patch({ movingAverageWindow: normalizeMovingAverageWindow(movingAverageWindow) })}/></label>
      <label>Минимум значений в окне<NumberInput min="1" max={String(config.movingAverageWindow ?? 12)} value={Math.min(config.movingAverageWindow ?? 12, config.movingAverageMinObservations ?? config.movingAverageWindow ?? 12)} onValueChange={(value) => patch({ movingAverageMinObservations: Math.max(1, Math.round(value)) })}/></label>
    </div></details>
    <details className="settings-group moving-average-source-settings"><summary>Исходные данные</summary><div>
      <PercentControl label="Непрозрачность исходных данных, %" min={5} max={80} value={Math.round((config.movingAverageRawOpacity ?? .22) * 1000) / 10} onValueChange={(value) => patch({ movingAverageRawOpacity: value / 100 })}/>
    </div></details>
  </>
  if (config.kind === 'bump') return <details className="settings-group line-variant-settings" open><summary>Динамика рейтинга</summary><div>
    <SettingsCheckbox isSelected={config.bumpSmooth ?? true} onChange={(bumpSmooth) => patch({ bumpSmooth })}>Плавные линии</SettingsCheckbox>
  </div></details>
  if (config.kind === 'dot-plot') return <details className="settings-group line-variant-settings" open><summary>Компоновка</summary><div>
    <fieldset><legend>Ориентация и порядок</legend>
      <label>Ориентация<select value={config.dumbbellOrientation ?? 'horizontal'} onChange={(event) => patch({ dumbbellOrientation: event.target.value as ChartConfig['dumbbellOrientation'], showHorizontalGrid: event.target.value === 'vertical', showVerticalGrid: event.target.value === 'horizontal' })}><option value="horizontal">Горизонтальная</option><option value="vertical">Вертикальная</option></select></label>
      {xKind === 'other' && <label>Сортировка<select value={config.barCategorySort ?? 'none'} onChange={(event) => patch({ barCategorySort: event.target.value as ChartConfig['barCategorySort'] })}><option value="none">Как в данных</option><option value="value-desc">По убыванию значения</option><option value="value-asc">По возрастанию значения</option></select></label>}
    </fieldset>
    <small className="settings-note">Каждый выбранный показатель представлен точкой. Пропущенные значения не отображаются.</small>
  </div></details>
  if (isPairedComparisonChart(config.kind)) return <>
    <details className="settings-group line-variant-settings"><summary>Компоновка</summary><div>
      <label>Ориентация<select value={config.dumbbellOrientation ?? 'horizontal'} onChange={(event) => patch({ dumbbellOrientation: event.target.value as NonNullable<ChartConfig['dumbbellOrientation']>, showHorizontalGrid: event.target.value === 'vertical', showVerticalGrid: event.target.value === 'horizontal' })}><option value="horizontal">Горизонтальная</option><option value="vertical">Вертикальная</option></select></label>
      <label>Сортировка<select value={config.dumbbellSort ?? 'none'} onChange={(event) => patch({ dumbbellSort: event.target.value as ChartConfig['dumbbellSort'] })}><option value="none">Как в данных</option><option value="difference">По изменению</option><option value="start">По начальному значению</option><option value="end">По конечному значению</option></select></label>
      {(config.dumbbellSort ?? 'none') !== 'none' && <label>Направление<select value={config.dumbbellSortDirection ?? 'desc'} onChange={(event) => patch({ dumbbellSortDirection: event.target.value as ChartConfig['dumbbellSortDirection'] })}><option value="desc">По убыванию</option><option value="asc">По возрастанию</option></select></label>}
    </div></details>
    <details className="settings-group comparison-connector-settings"><summary>{config.kind === 'arrow-plot' ? 'Линии' : 'Соединитель'}</summary><div>
      {config.kind === 'arrow-plot' && <PairedComparisonColorFields config={config} patch={patch}/>}
      <StrokeStylePicker label="Тип линии" value={config.dumbbellConnectorType ?? 'solid'} onChange={(dumbbellConnectorType) => patch({ dumbbellConnectorType })}/>
      <div className="fred-grid"><label>Толщина, px<NumberInput min="0.5" max="12" step="0.5" value={config.dumbbellConnectorWidth ?? 3} onValueChange={(dumbbellConnectorWidth) => patch({ dumbbellConnectorWidth })}/></label><PercentControl label="Непрозрачность, %" min={5} max={100} value={Math.round((config.dumbbellConnectorOpacity ?? 1) * 1000) / 10} onValueChange={(value) => patch({ dumbbellConnectorOpacity: value / 100 })}/></div>
    </div></details>
  </>
  if (config.kind === 'step-line') return <details className="settings-group step-transition-settings" open>
    <summary>Переход ступени</summary>
    <div>
      <label>Переход между значениями
        <select value={config.stepPosition ?? 'end'} onChange={(event) => patch({ stepPosition: event.target.value as ChartConfig['stepPosition'] })}>
          <option value="end">После значения</option><option value="start">До значения</option>
        </select>
      </label>
      <small className="settings-note">Определяет, к какой точке относится горизонтальный участок ступени.</small>
    </div>
  </details>
  if (isNativeIntervalKind(config.kind)) return <IntervalLayoutSettings selectedSeriesName={selectedSeriesName} onSelectSeries={onSelectSeries} config={config} series={series} table={table} dateAxis={xKind === 'date'} patch={patch}/>
  return null
}

interface ComparisonFieldsProps {
  config: ChartConfig
  patch(values: Partial<ChartConfig>): void
}

export function PairedComparisonLabelFields({ config, patch }: ComparisonFieldsProps) {
  const startShown = config.showValues && (config.dumbbellShowStartValue ?? true)
  const endShown = config.showValues && (config.dumbbellShowEndValue ?? true)
  const vertical = config.dumbbellOrientation === 'vertical'
  return <>
    <fieldset><legend>Начало</legend>
      <SettingsCheckbox isSelected={startShown} onChange={(dumbbellShowStartValue) => patch({ showValues: dumbbellShowStartValue || endShown, dumbbellShowStartValue, dumbbellShowEndValue: endShown })}>Показывать начальное значение</SettingsCheckbox>
    </fieldset>
    <fieldset><legend>Конец</legend>
      <SettingsCheckbox isSelected={endShown} onChange={(dumbbellShowEndValue) => patch({ showValues: startShown || dumbbellShowEndValue, dumbbellShowStartValue: startShown, dumbbellShowEndValue })}>Показывать конечное значение</SettingsCheckbox>
    </fieldset>
    <fieldset><legend>Изменение</legend>
      <SettingsCheckbox isSelected={config.dumbbellShowDifference ?? false} onChange={(dumbbellShowDifference) => patch({ dumbbellShowDifference })}>Показывать изменение между точками</SettingsCheckbox>
      {(config.dumbbellShowDifference ?? false) && <><label>Формат изменения<select value={config.dumbbellDifferenceFormat ?? 'absolute'} onChange={(event) => patch({ dumbbellDifferenceFormat: event.target.value as ChartConfig['dumbbellDifferenceFormat'] })}><option value="absolute">Абсолютное значение</option><option value="percent">Процентное изменение</option></select></label>{(config.dumbbellDifferenceFormat ?? 'absolute') === 'percent' && <label>Знаков после запятой<NumberInput min="0" max="6" value={config.dumbbellPercentDecimals ?? 0} onValueChange={(dumbbellPercentDecimals) => patch({ dumbbellPercentDecimals: Math.round(dumbbellPercentDecimals) })}/></label>}<label>Расположение подписи<select value={config.dumbbellDifferencePosition ?? 'middle'} onChange={(event) => patch({ dumbbellDifferencePosition: event.target.value as ChartConfig['dumbbellDifferencePosition'] })}><option value="start">{config.dumbbellOrientation === 'vertical' ? 'Выше точек' : 'Слева от точек'}</option><option value="middle">Между точками</option><option value="end">{config.dumbbellOrientation === 'vertical' ? 'Ниже точек' : 'Справа от точек'}</option></select></label></>}
    </fieldset>
    {(startShown || endShown) && <label>Положение подписей<select value={config.valueLabelPosition === 'top' || config.valueLabelPosition === 'bottom' ? config.valueLabelPosition : 'auto'} onChange={(event) => patch({ valueLabelPosition: event.target.value as ChartConfig['valueLabelPosition'] })}><option value="auto">По краям пары</option><option value="top">{vertical ? 'Сверху' : 'Справа'}</option><option value="bottom">{vertical ? 'Снизу' : 'Слева'}</option></select></label>}
  </>
}

export function PairedComparisonColorFields({ config, patch }: ComparisonFieldsProps) {
  const arrowPlot = config.kind === 'arrow-plot'
  const colorLabel = arrowPlot ? 'Цвет линии' : 'Цвет соединителя'
  return <fieldset><legend>{arrowPlot ? 'Цвет линий' : 'Соединитель'}</legend>
    <SettingsCheckbox isSelected={config.dumbbellColorByChange ?? false} onChange={(dumbbellColorByChange) => patch({ dumbbellColorByChange })}>Цвет по направлению изменения</SettingsCheckbox>
    {config.dumbbellColorByChange ? <><label>Рост<ColorControl value={config.dumbbellIncreaseColor ?? '#168a72'} onChange={(dumbbellIncreaseColor) => patch({ dumbbellIncreaseColor })}/></label><label>Снижение<ColorControl value={config.dumbbellDecreaseColor ?? '#db5a5a'} onChange={(dumbbellDecreaseColor) => patch({ dumbbellDecreaseColor })}/></label><label>Без изменения<ColorControl value={config.dumbbellNeutralColor ?? '#777580'} onChange={(dumbbellNeutralColor) => patch({ dumbbellNeutralColor })}/></label></> : <label>{colorLabel}<ColorControl title={colorLabel} value={config.dumbbellConnectorColor ?? config.gridColor} onChange={(dumbbellConnectorColor) => patch({ dumbbellConnectorColor })}/></label>}
  </fieldset>
}
