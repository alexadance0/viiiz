import { SettingLabel } from './SettingHelp'
import { PercentControl } from './PercentControl'
import { getSeriesColor } from '../core/seriesColor'
import { distributionVisualDefaults, isDistributionChart, isObservationPlot } from '../core/chartKinds'
import type { ChartConfig, DataTable } from '../core/types'
import { ColorControl } from './PickerControls'
import { NumberInput, OptionalNumberInput } from './NumberInput'
import { SettingsCheckbox } from './SettingsCheckbox'
import { resolveDistributionViolinSplitSelection } from '../features/chart-types/distribution/splitSelection'
import './DistributionSettings.css'

interface Props { config: ChartConfig; table: DataTable; onChange(config: ChartConfig): void }

const hasDensity = (kind: ChartConfig['kind']) => kind === 'violinplot' || kind === 'raincloud' || kind === 'kde-plot' || kind === 'ridgeline'


export const usesDistributionSettingsGroups = (kind: ChartConfig['kind']) => isDistributionChart(kind) && kind !== 'violinplot'

function distributionCategories(config: ChartConfig, table: DataTable) {
  const groupField = config.distributionGroupField
  const discovered = groupField ? [...new Set(table.rows.flatMap((row) => config.yFields.some((field) => typeof row[field] === 'number' && Number.isFinite(row[field])) ? [String(row[groupField] ?? 'Без категории')] : []))] : []
  const categories = [...(config.distributionCategoryOrder ?? []).filter((category) => discovered.includes(category)), ...discovered.filter((category) => !(config.distributionCategoryOrder ?? []).includes(category))]
  return { categories, discovered }
}

export function DistributionCategoryLabels({ config, table, onChange }: Props) {
  if (!isObservationPlot(config.kind)) return null
  const { categories } = distributionCategories(config, table)
  if (!categories.length) return null
  const styles = config.distributionCategoryStyles ?? {}
  return <fieldset>
    <legend>Подписи категорий</legend>
    {categories.map((category) => <label key={category}>{category}
      <input aria-label={`Подпись категории ${category}`} value={styles[category]?.label ?? ''} placeholder={category}
        onChange={(event) => onChange({ ...config, distributionCategoryStyles: { ...styles, [category]: { ...styles[category], label: event.target.value } } })}/>
    </label>)}
  </fieldset>
}

export function DistributionColorFields({ config, table, onChange }: Props) {
  const { categories, discovered } = distributionCategories(config, table)
  const styles = config.distributionCategoryStyles ?? {}
  const colorsByMeasure = config.distributionLayoutMode === 'categories'
  const firstMeasure = config.seriesOrder?.find((field) => config.yFields.includes(field)) ?? config.yFields[0] ?? config.yField
  return <>
    {categories.length > 0 && (!colorsByMeasure || config.kind === 'ridgeline') && <fieldset>
      <legend>Цвета категорий</legend>
      {colorsByMeasure && config.yFields.length > 1 && <small>Цвет категории применяется ко всем её кривым.</small>}
      {categories.map((category) => <label key={category}>{styles[category]?.label?.trim() || category}<ColorControl
        title={`Цвет категории ${category}`}
        value={styles[category]?.color ?? (colorsByMeasure ? getSeriesColor(config, firstMeasure, 0) : getSeriesColor(config, category, discovered.indexOf(category)))}
        swatches={config.palette}
        onChange={(color) => onChange({ ...config, distributionCategoryStyles: { ...styles, [category]: { ...styles[category], color } } })}
      /></label>)}
    </fieldset>}
  </>
}

function DensityFillSettings({ config, onChange }: Omit<Props, 'table'>) {
  return <details className="settings-group fill-settings"><summary>Заливка</summary><div>
    <PercentControl label="Непрозрачность заливки, %" min={0} max={100} value={Math.round((config.distributionDensityFillOpacity ?? .2) * 1000) / 10} onValueChange={(value) => onChange({ ...config, distributionDensityFillOpacity: value / 100 })}/>
  </div></details>
}

export function DistributionSettings({ config, table, onChange }: Props) {
  const set = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const observationPlot = isObservationPlot(config.kind)
  const showMedian = config.distributionShowMedian ?? !observationPlot
  const counts = config.kind === 'counts-plot'
  const barcode = config.kind === 'barcode-plot'
  const groupField = config.distributionGroupField
  const { categories } = distributionCategories(config, table)
  const categoryStyles = config.distributionCategoryStyles ?? {}
  const visibleCategories = categories.filter((category) => categoryStyles[category]?.visible !== false)
  const layoutMode = config.distributionLayoutMode ?? 'measures'
  const split = resolveDistributionViolinSplitSelection(layoutMode, visibleCategories, config.yFields, config.distributionViolinSplitFirst, config.distributionViolinSplitSecond)
  const splitOptions = split.options
  const optionLabel = (value: string) => layoutMode === 'measures' ? categoryStyles[value]?.label?.trim() || value : value
  const splitFirst = split.first
  const splitSecond = split.second
  const patchCategory = (category: string, values: Partial<NonNullable<ChartConfig['distributionCategoryStyles']>[string]>) => set({ distributionCategoryStyles: { ...categoryStyles, [category]: { ...categoryStyles[category], ...values } } })
  const moveCategory = (category: string, nextIndex: number) => {
    const order = [...categories], current = order.indexOf(category)
    if (current < 0 || nextIndex < 0 || nextIndex >= order.length) return
    order.splice(nextIndex, 0, ...order.splice(current, 1))
    set({ distributionCategoryOrder: order })
  }
  const setViolinMode = (distributionViolinMode: NonNullable<ChartConfig['distributionViolinMode']>) => set({ distributionViolinMode, ...(distributionViolinMode === 'split' ? { distributionViolinSplitFirst: splitFirst, distributionViolinSplitSecond: splitSecond } : {}) })

  const layout = <>
    {groupField && <label>Что расположить на оси<select value={layoutMode} onChange={(event) => set({ distributionLayoutMode: event.target.value as ChartConfig['distributionLayoutMode'] })}><option value="measures">Показатели — категории различаются цветом</option><option value="categories">Категории — показатели различаются цветом</option></select></label>}
    <label>Ориентация<select value={config.distributionOrientation ?? 'horizontal'} onChange={(event) => { const distributionOrientation = event.target.value as NonNullable<ChartConfig['distributionOrientation']>; set({ distributionOrientation, ...(distributionOrientation === 'horizontal' ? { showXAxisLine: true, showYAxisLine: false, showXTicks: true, showYTicks: false, showHorizontalGrid: true, showVerticalGrid: false } : { showXAxisLine: false, showYAxisLine: true, showXTicks: false, showYTicks: true, showHorizontalGrid: false, showVerticalGrid: true }) }) }}><option value="horizontal">Горизонтальная</option><option value="vertical">Вертикальная</option></select></label>
    {config.kind !== 'histogram' && config.kind !== 'kde-plot' && <label>Ширина ряда, %<NumberInput min="15" max="90" value={config.distributionWidth ?? 62} onValueChange={(distributionWidth) => set({ distributionWidth })}/></label>}
  </>
  const densitySmoothing = <label><SettingLabel clip="density-smoothing" text="Малое значение сохраняет локальные пики. Большое сглаживает их, чтобы было проще увидеть общую форму распределения.">Сглаживание плотности</SettingLabel><NumberInput aria-label="Сглаживание плотности" min="0.04" max="0.5" step="0.01" value={config.distributionBandwidth ?? .14} onValueChange={(distributionBandwidth) => set({ distributionBandwidth })}/></label>
  const pointFields = <><label>{counts ? 'Базовый размер, px' : 'Размер точек, px'}<NumberInput min="3" max="30" value={config.distributionPointSize ?? 9} onValueChange={(distributionPointSize) => set({ distributionPointSize })}/></label><PercentControl label="Непрозрачность точек, %" min={10} max={100} value={Math.round((config.distributionPointOpacity ?? .4) * 1000) / 10} onValueChange={(value) => set({ distributionPointOpacity: value / 100 })}/></>
  const medianFields = <>
    {showMedian && <div className="settings-pair"><label>Толщина линии, px<NumberInput min="0.5" max="12" step="0.5" value={config.distributionSummaryWidth ?? 3} onValueChange={(distributionSummaryWidth) => set({ distributionSummaryWidth })}/></label><label>Длина линии, %<NumberInput min="20" max="200" step="5" value={config.distributionSummaryLength ?? 100} onValueChange={(distributionSummaryLength) => set({ distributionSummaryLength })}/></label></div>}
  </>
  const categoryList = categories.length > 0 && <section className="distribution-category-editor"><header><div>{observationPlot && <strong>Порядок категорий</strong>}<small>{visibleCategories.length} из {categories.length} отображаются</small></div></header><div>{categories.map((category, index) => { const style = categoryStyles[category] ?? {}, count = table.rows.filter((row) => String(row[groupField!] ?? 'Без категории') === category && config.yFields.some((field) => typeof row[field] === 'number' && Number.isFinite(row[field]))).length, visible = style.visible !== false; return <div className={visible ? '' : 'is-hidden'} key={category}>
      <SettingsCheckbox className="distribution-category-toggle" ariaLabel={`Показывать категорию ${category}`} isSelected={visible} isDisabled={visible && visibleCategories.length === 1} onChange={(nextVisible) => patchCategory(category, { visible: nextVisible })}><span className="sr-only">Показывать</span></SettingsCheckbox>
      {observationPlot
        ? <div className="distribution-category-name">{style.label?.trim() || category}<small>строк с данными: {count}</small></div>
        : <label><input aria-label={`Подпись категории ${category}`} value={style.label ?? ''} placeholder={category} onChange={(event) => patchCategory(category, { label: event.target.value })}/><small>строк с данными: {count}</small></label>}
      <span><button type="button" aria-label={`Поднять категорию ${category}`} disabled={index === 0} onClick={() => moveCategory(category, index - 1)}>↑</button><button type="button" aria-label={`Опустить категорию ${category}`} disabled={index === categories.length - 1} onClick={() => moveCategory(category, index + 1)}>↓</button></span>
    </div> })}</div></section>
  const categoryNote = <small className="settings-note">В режиме показателей цвет обозначает категорию. В обратном режиме каждая категория становится позицией оси, а цвет обозначает показатель.{config.kind === 'ridgeline' && ' Индивидуальный цвет категории можно задать в «Цветах».'}</small>
  const reset = <button type="button" className="reset-element" onClick={() => set({ ...distributionVisualDefaults(config.kind), distributionLayoutMode: 'measures', distributionCategoryOrder: undefined, distributionCategoryStyles: undefined, distributionOrientation: 'horizontal', distributionPointOpacity: .4, distributionTickWidth: 2, distributionJitter: .32, distributionBandwidth: .14, distributionViolinMode: 'full', distributionViolinSummaryMode: 'box', distributionViolinShowWhiskers: true, distributionViolinHalfSide: 'second', distributionViolinSplitFirst: undefined, distributionViolinSplitSecond: undefined, distributionShowPoints: true, distributionShowAllPoints: false, distributionSummaryStatistic: 'median', distributionShowOutliers: true, distributionBinCount: 12, distributionHistogramMin: null, distributionHistogramMax: null, distributionHistogramLabels: 'none', distributionHistogramUnit: 'count', distributionHistogramRangeDecimals: 1, distributionDensityFillOpacity: .2, distributionRidgelineOverlap: 35, distributionLabelField: undefined, distributionShowLabels: false, distributionLabelPosition: 'right' })}>Сбросить параметры</button>

  if (config.kind === 'violinplot') return <>
    <details className="settings-group distribution-settings">
      <summary>Форма распределения</summary>
      <div>
        {layout}
        <label><SettingLabel clip="violin-shape" text="Чем шире силуэт, тем плотнее наблюдения. Полная скрипка зеркальна, половина экономит место, разделённая сравнивает две группы на одной оси.">Форма скрипки</SettingLabel><select aria-label="Форма скрипки" value={config.distributionViolinMode ?? 'full'} onChange={(event) => setViolinMode(event.target.value as NonNullable<ChartConfig['distributionViolinMode']>)}><option value="full">Полная</option><option value="half">Половина</option><option value="split" disabled={splitOptions.length < 2}>Разделённая на две выбранные группы</option></select></label>
        {config.distributionViolinMode === 'half' && <label><SettingLabel clip="violin-side" text="Размещает силуэт по одну или другую сторону оси. Стороны зависят от ориентации графика.">Сторона половины</SettingLabel><select aria-label="Сторона половины" value={config.distributionViolinHalfSide ?? 'second'} onChange={(event) => set({ distributionViolinHalfSide: event.target.value as ChartConfig['distributionViolinHalfSide'] })}><option value="first">Слева / сверху</option><option value="second">Справа / снизу</option></select></label>}
        {config.distributionViolinMode === 'split' && splitOptions.length >= 2 && <div className="distribution-split-pair"><label>Первая половина<select value={splitFirst} onChange={(event) => set({ distributionViolinSplitFirst: event.target.value, distributionViolinSplitSecond: event.target.value === splitSecond ? splitOptions.find((option) => option !== event.target.value) : splitSecond })}>{splitOptions.filter((option) => option !== splitSecond).map((option) => <option value={option} key={option}>{optionLabel(option)}</option>)}</select></label><label>Вторая половина<select value={splitSecond} onChange={(event) => set({ distributionViolinSplitSecond: event.target.value })}>{splitOptions.filter((option) => option !== splitFirst).map((option) => <option value={option} key={option}>{optionLabel(option)}</option>)}</select></label></div>}
        {config.distributionViolinMode === 'split' && splitOptions.length < 2 && <small className="settings-note">Для разделённой скрипки оставьте видимыми как минимум две группы.</small>}
        {densitySmoothing}
        {reset}
      </div>
    </details>
    <details className="settings-group violin-statistics-settings">
      <summary>Медиана и квартили</summary>
      <div>
        <label><SettingLabel clip="violin-summary" text="Медиана делит наблюдения пополам. Бокс или линии отмечают Q1 и Q3 — границы центральных 50% значений.">Медиана и IQR</SettingLabel><select aria-label="Медиана и IQR" value={config.distributionViolinSummaryMode ?? 'box'} onChange={(event) => set({ distributionViolinSummaryMode: event.target.value as ChartConfig['distributionViolinSummaryMode'] })}><option value="box">Внутренний бокс</option><option value="lines">Поперечные линии Q1, медианы и Q3</option></select></label>
        <SettingsCheckbox ariaLabel="Показывать диапазон 1,5 IQR" isSelected={config.distributionViolinShowWhiskers ?? true} onChange={(distributionViolinShowWhiskers) => set({ distributionViolinShowWhiskers })}><SettingLabel clip="violin-whiskers" text="Усы тянутся от квартилей до крайних наблюдений в пределах 1,5 межквартильного размаха. Отдельные выбросы могут лежать дальше.">Показывать диапазон 1,5 IQR</SettingLabel></SettingsCheckbox>
        <SettingsCheckbox isSelected={showMedian} onChange={(distributionShowMedian) => set({ distributionShowMedian })}>Показывать медиану</SettingsCheckbox>
        {medianFields}
      </div>
    </details>
    <details className="settings-group violin-observations-settings">
      <summary>Наблюдения</summary>
      <div>
        <SettingsCheckbox isSelected={config.distributionShowPoints ?? true} onChange={(distributionShowPoints) => set({ distributionShowPoints })}>Показывать наблюдения поверх формы</SettingsCheckbox>
        {pointFields}
      </div>
    </details>
    <DensityFillSettings config={config} onChange={onChange}/>
    {categoryList && <details className="settings-group violin-categories-settings">
      <summary>Категории</summary>
      <div>{categoryList}{categoryNote}</div>
    </details>}
  </>

  const raincloud = config.kind === 'raincloud'
  const histogram = config.kind === 'histogram'
  const showPoints = raincloud ? config.distributionShowPoints ?? true : (config.distributionShowAllPoints ?? false) || (config.distributionShowOutliers ?? true)
  return <>
    <details className="settings-group distribution-settings"><summary>Компоновка</summary><div>
      {layout}
      {config.kind === 'ridgeline' && <label>Перекрытие рядов, %<NumberInput min="0" max="300" step="5" value={config.distributionRidgelineOverlap ?? 35} onValueChange={(distributionRidgelineOverlap) => set({ distributionRidgelineOverlap })}/></label>}
      {reset}
    </div></details>
    {hasDensity(config.kind) && <details className="settings-group distribution-density-settings"><summary>Плотность</summary><div>{densitySmoothing}</div></details>}
    {hasDensity(config.kind) && <DensityFillSettings config={config} onChange={onChange}/>}
    {histogram && <details className="settings-group histogram-bars-settings"><summary>Для всех столбцов</summary><div>
      <PercentControl label="Непрозрачность столбцов, %" min={10} max={100} value={Math.round((config.distributionPointOpacity ?? .4) * 1000) / 10} onValueChange={(value) => onChange({ ...config, distributionPointOpacity: value / 100 })}/>
    </div></details>}
    {histogram && <details className="settings-group histogram-interval-settings"><summary>Интервалы и подсчёт</summary><div>
      <label>Режим подсчёта<select aria-label="Режим подсчёта" value={config.distributionHistogramUnit ?? 'count'} onChange={(event) => set({ distributionHistogramUnit: event.target.value === 'percent' ? 'percent' : 'count' })}><option value="count">Число наблюдений</option><option value="percent">Доля наблюдений, %</option></select></label>
      <label><SettingLabel clip="histogram-bins" text="Гистограмма считает наблюдения в каждом интервале. Больше интервалов показывает больше деталей, но делает столбцы менее устойчивыми к отдельным наблюдениям.">Количество интервалов</SettingLabel><NumberInput aria-label="Количество интервалов" min="3" max="80" step="1" value={config.distributionBinCount ?? 12} onValueChange={(distributionBinCount) => set({ distributionBinCount: Math.round(distributionBinCount) })}/></label>
      <div className="settings-pair"><label>Начало диапазона<OptionalNumberInput value={config.distributionHistogramMin} onValueChange={(distributionHistogramMin) => set({ distributionHistogramMin })}/></label><label>Конец диапазона<OptionalNumberInput value={config.distributionHistogramMax} onValueChange={(distributionHistogramMax) => set({ distributionHistogramMax })}/></label></div>
    </div></details>}
    {observationPlot && <details className="settings-group distribution-marks-settings"><summary>{barcode ? 'Штрихи' : counts ? 'Частоты' : 'Точки'}</summary><div>
      {barcode ? <><label>Толщина штрихов, px<NumberInput min="0.5" max="8" step="0.5" value={config.distributionTickWidth ?? 2} onValueChange={(distributionTickWidth) => set({ distributionTickWidth })}/></label><PercentControl label="Непрозрачность штрихов, %" min={10} max={100} value={Math.round((config.distributionPointOpacity ?? .4) * 1000) / 10} onValueChange={(value) => set({ distributionPointOpacity: value / 100 })}/></> : pointFields}
      {config.kind === 'jitter-plot' && <label>Разброс точек<NumberInput min="0" max="0.45" step="0.05" value={config.distributionJitter ?? .32} onValueChange={(distributionJitter) => set({ distributionJitter })}/></label>}
    </div></details>}
    <details className="settings-group distribution-statistics-settings"><summary>Статистика</summary><div>
      <SettingsCheckbox isSelected={showMedian} onChange={(distributionShowMedian) => set({ distributionShowMedian })}>{observationPlot ? 'Показывать центральную линию' : 'Показывать медиану'}</SettingsCheckbox>
      {observationPlot && showMedian && <label>Значение центральной линии<select value={config.distributionSummaryStatistic ?? 'median'} onChange={(event) => set({ distributionSummaryStatistic: event.target.value as ChartConfig['distributionSummaryStatistic'] })}><option value="median">Медиана</option><option value="mean">Среднее значение</option></select></label>}
      {medianFields}
      {raincloud && <SettingsCheckbox isSelected={config.distributionViolinShowWhiskers ?? true} onChange={(distributionViolinShowWhiskers) => set({ distributionViolinShowWhiskers })}>Показывать диапазон 1,5 IQR</SettingsCheckbox>}
    </div></details>
    {(config.kind === 'boxplot' || raincloud) && <details className="settings-group distribution-observations-settings"><summary>Наблюдения</summary><div>
      {raincloud ? <SettingsCheckbox isSelected={showPoints} onChange={(distributionShowPoints) => set({ distributionShowPoints })}>Показывать наблюдения</SettingsCheckbox> : <><SettingsCheckbox isSelected={config.distributionShowAllPoints ?? false} onChange={(distributionShowAllPoints) => set({ distributionShowAllPoints })}>Показывать все наблюдения</SettingsCheckbox>{!(config.distributionShowAllPoints ?? false) && <SettingsCheckbox isSelected={config.distributionShowOutliers ?? true} onChange={(distributionShowOutliers) => set({ distributionShowOutliers })}>Показывать выбросы</SettingsCheckbox>}</>}
      {raincloud && showPoints && <label><SettingLabel clip="raincloud-points" text="Наблюдения можно наложить на бокс или вынести в отдельную строку, чтобы точки и квартильные линии легче различались.">Расположение точек</SettingLabel><select aria-label="Расположение точек" value={config.distributionRaincloudPointMode ?? 'overlay'} onChange={(event) => set({ distributionRaincloudPointMode: event.target.value as ChartConfig['distributionRaincloudPointMode'] })}><option value="overlay">Поверх boxplot</option><option value="separate">Отдельной строкой</option></select></label>}
      {showPoints && pointFields}
    </div></details>}
    {categoryList && <details className="settings-group distribution-categories-settings"><summary>Категории</summary><div>{categoryList}{categoryNote}</div></details>}
  </>
}
