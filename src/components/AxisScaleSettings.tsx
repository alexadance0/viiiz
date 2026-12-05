import './AxisScaleSettings.css'
import { useMemo, useState, type ReactNode } from 'react'
import { Tabs } from '@heroui/react'
import { isScatterChart, usesHorizontalAxes } from '../core/chartKinds'
import type { AxisScaleReadout } from '../features/chart-renderer/echarts/axisScaleReadout'
import { SettingLabel } from './SettingHelp'
import { axisDateFormats, axisDateFormatsByFrequency as formats } from '../core/axisDateFormats'
import type { ChartConfig, DataTable, DateLabelFormat, TimeFrequency } from '../core/types'
import { DateControl } from './PickerControls'
import { OptionalNumberInput } from './NumberInput'
import { effectiveDateStepUnit, planDateAxisTicks } from '../core/chartDateAxis'
import { slopeDateLabelPreview } from '../features/chart-types/slope/compiler'

interface Props { readout?: AxisScaleReadout; config: ChartConfig; xKind: 'date' | 'number' | 'other'; frequency?: TimeFrequency; hideValueAxis?: boolean; distributionOrientation?: 'horizontal' | 'vertical'; onChange(config: ChartConfig): void }
const formatGroups = [
  ['day', 'Дни и полные даты'], ['week', 'Недели'], ['month', 'Месяцы'], ['quarter', 'Кварталы'], ['half', 'Полугодия'], ['year', 'Годы'],
] as const
type FormatGroup = typeof formatGroups[number][0]
const formatGroup = (format: DateLabelFormat): FormatGroup => {
  if (format.startsWith('day-') || format.startsWith('date-')) return 'day'
  return formatGroups.find(([group]) => format.includes(group))?.[0] ?? 'day'
}
function updateScale(config: ChartConfig, values: Partial<ChartConfig>, onChange: Props['onChange']) {
  const next = { ...config, ...values }
  if (next.kind !== 'slope' && next.dateAxisStepUnit && next.dateAxisStepUnit !== 'auto') {
    next.dateAxisStepUnit = effectiveDateStepUnit(next) ?? next.dateAxisStepUnit
  }
  onChange(next)
}

interface DateAxisLabelProps {
  config: ChartConfig
  table?: DataTable
  frequency?: TimeFrequency
  showAnchor?: boolean
  onChange(config: ChartConfig): void
}

export function DateAxisLabelFields({ config, table, frequency = 'irregular', showAnchor = true, onChange }: DateAxisLabelProps) {
  const slope = config.kind === 'slope'
  const selectedFormat = config.dateLabelFormat ?? 'auto'
  const availableFormats = formats[frequency]
  const savedFormat = availableFormats.some(([value]) => value === selectedFormat)
    ? undefined
    : axisDateFormats.find(([value]) => value === selectedFormat)
  const preview = useMemo(() => table && (slope
    ? slopeDateLabelPreview(table, config)
    : planDateAxisTicks(table.rows.map((row) => row[config.xField]), table, config)?.ticks.slice(0, 2).map(({ label }) => label)), [config, slope, table])

  return <section className="date-axis-label-fields">
    <label>Формат подписей<select value={selectedFormat} onChange={(event) => updateScale(config, { dateLabelFormat: event.target.value as DateLabelFormat }, onChange)}>
      <option value="auto">Автоматически</option>
      {savedFormat && <option value={savedFormat[0]}>{savedFormat[1]}</option>}
      {formatGroups.map(([group, label]) => {
        const options = availableFormats.filter(([value]) => formatGroup(value) === group)
        return options.length ? <optgroup label={label} key={group}>{options.map(([value, optionLabel]) =>
          <option value={value} key={value}>{slope && value.includes('-context-') ? optionLabel.split(',')[0] : optionLabel}</option>
        )}</optgroup> : null
      })}
    </select></label>
    {!!preview?.length && <div className="date-axis-label-preview">
      <small>Пример на данных</small>
      <output aria-label="Предпросмотр подписей дат">
        <span>{preview[0]}</span>
        {preview[1] && <><span aria-hidden="true">→</span><span>{preview[1]}</span></>}
      </output>
    </div>}
    {showAnchor && !slope && <div className="date-axis-anchor">
      <span>Начать подписи с</span>
      <DateControl label="Начать подписи с" value={config.dateAxisAnchor ?? ''} min={config.xAxisMin || undefined} max={config.xAxisMax || undefined} onChange={(dateAxisAnchor) => updateScale(config, { dateAxisAnchor: dateAxisAnchor || undefined }, onChange)}/>
      <small>При автоматическом отсчёте используются календарные границы.</small>
    </div>}
  </section>
}

const scaleNumber = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 12 })
const scaleDate = new Intl.DateTimeFormat('ru-RU')
const stepPlural = new Intl.PluralRules('ru-RU')
const calendarUnits = {
  day: ['день', 'дня', 'дней'], week: ['неделя', 'недели', 'недель'],
  month: ['месяц', 'месяца', 'месяцев'], quarter: ['квартал', 'квартала', 'кварталов'],
  half: ['полугодие', 'полугодия', 'полугодий'], year: ['год', 'года', 'лет'],
}

function ScaleReadout({ scale }: { scale?: AxisScaleReadout['x'] }) {
  if (!scale) return null
  const format = (value: number) => scale.date ? scaleDate.format(value) : scaleNumber.format(value)
  const calendar = scale.calendarStep
  const plural = calendar ? stepPlural.select(calendar.count) : undefined
  const step = calendar ? `${calendar.count} ${calendarUnits[calendar.unit][plural === 'one' ? 0 : plural === 'few' ? 1 : 2]}`
    : scale.step == null ? undefined : `${scale.logarithmic ? '×' : ''}${scaleNumber.format(scale.step)}`
  return <div className="axis-readout">
    <strong>На графике</strong>
    <dl aria-label="Фактическая шкала">
      <div><dt>От</dt><dd>{format(scale.min)}</dd></div>
      <div><dt>До</dt><dd>{format(scale.max)}</dd></div>
      {step && <div><dt>Шаг</dt><dd>{step}</dd></div>}
    </dl>
  </div>
}

export function AxisLabelLayoutFields({ config, onChange }: {
  config: ChartConfig
  onChange(values: Partial<ChartConfig>): void
}) {
  return <div className="fred-grid axis-label-layout">
    <label>Поворот, °<select value={config.xAxisLabelRotate ?? 'auto'} onChange={(event) => onChange({ xAxisLabelRotate: event.target.value === 'auto' ? 'auto' : Number(event.target.value) as Exclude<ChartConfig['xAxisLabelRotate'], 'auto'> })}>
      <option value="auto">Автоматически</option>
      {[0, 30, 45, 60, 90].map((value) => <option value={value} key={value}>{value}°</option>)}
    </select></label>
    {!isScatterChart(config.kind) && <label><SettingLabel clip="long-labels" text="Длинные подписи можно оставить целиком, перенести на несколько строк или обрезать до ширины категории.">Длинный текст</SettingLabel><select aria-label="Длинный текст" value={config.xAxisLabelOverflow ?? 'auto'} onChange={(event) => onChange({ xAxisLabelOverflow: event.target.value as ChartConfig['xAxisLabelOverflow'] })}>
      <option value="auto">Не переносить</option><option value="wrap">Переносить</option><option value="truncate">Сокращать</option>
    </select></label>}
  </div>
}

export function AxisScaleFields({ config, xKind, frequency, readout, hideValueAxis = false, distributionOrientation, onChange }: Props) {
  const set = (values: Partial<ChartConfig>) => updateScale(config, values, onChange)
  const slope = config.kind === 'slope'
  const log = config.yAxisScaleType === 'log' && !distributionOrientation
  const xName = usesHorizontalAxes(config) ? 'Ось Y' : 'Ось X'
  const yName = xName === 'Ось X' ? 'Ось Y' : 'Ось X'
  const [selected, setSelected] = useState(distributionOrientation || xKind === 'other' ? 'y' : 'x')
  const resetX = () => set({ xAxisMin: '', xAxisMax: '', xAxisStep: null, dateAxisStepUnit: 'auto', dateAxisAnchor: undefined })
  const resetY = () => set({ yAxisMin: null, yAxisMax: null, yAxisStep: null, ...(distributionOrientation ? { yAxisScaleType: 'linear' } : {}) })
  const xEdited = Boolean(config.xAxisMin || config.xAxisMax || config.xAxisStep != null || config.dateAxisStepUnit && config.dateAxisStepUnit !== 'auto' || config.dateAxisAnchor)
  const yEdited = config.yAxisMin != null || config.yAxisMax != null || config.yAxisStep != null

  const xFields = <section className="axis-scale-fields">
    {xKind === 'date' && <div className="fred-grid axis-date-bounds">
      <div><span>От</span><DateControl label="Дата начала диапазона" value={config.xAxisMin ?? ''} max={config.xAxisMax || undefined} onChange={(xAxisMin) => set({ xAxisMin })}/></div>
      <div><span>До</span><DateControl label="Дата конца диапазона" value={config.xAxisMax ?? ''} min={config.xAxisMin || undefined} onChange={(xAxisMax) => set({ xAxisMax })}/></div>
    </div>}
    {xKind === 'number' && <div className="fred-grid">
      <label>Минимум<input type="number" value={config.xAxisMin ?? ''} placeholder="Авто" onChange={(event) => set({ xAxisMin: event.target.value })}/></label>
      <label>Максимум<input type="number" value={config.xAxisMax ?? ''} placeholder="Авто" onChange={(event) => set({ xAxisMax: event.target.value })}/></label>
    </div>}
    {!slope && xKind === 'date' && <div className="fred-grid axis-date-step">
      <label>Единица интервала<select value={config.dateAxisStepUnit ?? 'auto'} onChange={(event) => set({ dateAxisStepUnit: event.target.value as ChartConfig['dateAxisStepUnit'], xAxisStep: event.target.value === 'auto' ? null : config.xAxisStep ?? 1 })}>
        <option value="auto">Автоматически</option><option value="day">День</option><option value="week">Неделя</option><option value="month">Месяц</option><option value="quarter">Квартал</option><option value="half">Полугодие</option><option value="year">Год</option>
      </select></label>
      <label>Шаг <OptionalNumberInput aria-label="Показывать каждый N-й период" min={1} value={config.xAxisStep} onValueChange={(value) => set({ xAxisStep: value == null ? null : Math.max(1, Math.round(value)) })}/></label>
    </div>}
    {!slope && xKind === 'number' && <label>Шаг шкалы<OptionalNumberInput min={1} value={config.xAxisStep} onValueChange={(value) => set({ xAxisStep: value == null ? null : Math.max(1, value) })}/></label>}
    {xKind !== 'other' && <ScaleReadout scale={readout?.x}/>}
    {xKind !== 'other' && xEdited && <button type="button" className="reset-element" onClick={resetX}>Вернуть автоматические границы и шаг</button>}
    {hideValueAxis && config.kind === 'dual-axis' && xKind === 'date' && <DateAxisLabelFields config={config} frequency={frequency} onChange={onChange}/>}
    {xKind === 'other' && !hideValueAxis && <small>Диапазон оси определяется категориями из данных.</small>}
  </section>

  const yFields = <section className="axis-scale-fields">
    {config.kind === 'bump' ? <small>Первое место сверху. Диапазон и шаг рассчитываются по рейтингу.</small> : <>
      {!distributionOrientation && config.kind !== 'stream-graph' && <label><SettingLabel clip="log-scale" text="На линейной шкале равные расстояния показывают равную разницу. На логарифмической — рост в одинаковое число раз.">Тип шкалы</SettingLabel><select aria-label="Тип шкалы" value={config.yAxisScaleType ?? 'linear'} onChange={(event) => set({ yAxisScaleType: event.target.value as ChartConfig['yAxisScaleType'], ...(event.target.value === 'log' ? { yAxisMin: null, yAxisStep: null, showZeroLine: false } : {}) })}>
        <option value="linear">Линейная</option><option value="log">Логарифмическая</option>
      </select></label>}
      {log ? <small>Границы и шаг рассчитываются по положительным значениям.</small> : <>
        <div className="fred-grid">
          <label>Минимум<OptionalNumberInput value={config.yAxisMin} onValueChange={(yAxisMin) => set({ yAxisMin })}/></label>
          <label>Максимум<OptionalNumberInput value={config.yAxisMax} onValueChange={(yAxisMax) => set({ yAxisMax })}/></label>
        </div>
        <label>Шаг шкалы<OptionalNumberInput min={0} value={config.yAxisStep} onValueChange={(yAxisStep) => set({ yAxisStep: yAxisStep != null && yAxisStep > 0 ? yAxisStep : null })}/></label>
      </>}
    </>}
    <ScaleReadout scale={readout?.y}/>
    {config.kind !== 'bump' && yEdited && <button type="button" className="reset-element" onClick={resetY}>Вернуть автоматические границы и шаг</button>}
  </section>
  if (hideValueAxis) return xFields
  if (config.kind === 'seasonal-line' || distributionOrientation && config.kind !== 'histogram' && config.kind !== 'kde-plot') return yFields

  const panel = (axis: 'x' | 'y', content: ReactNode) => <Tabs.Panel id={axis} key={axis} shouldForceMount>
    <div data-settings-search-reveal hidden={selected !== axis} inert={selected !== axis}>
      <button type="button" hidden data-settings-search-open onClick={() => setSelected(axis)}/>
      {content}
    </div>
  </Tabs.Panel>
  const distribution = Boolean(distributionOrientation)
  const tabs = [
    { id: 'x' as const, label: distribution ? `${xName} · ${config.kind === 'kde-plot' ? 'плотность' : 'частота'}` : xName, content: distribution ? <ScaleReadout scale={readout?.x}/> : xFields },
    { id: 'y' as const, label: distribution ? `${yName} · значения` : yName, content: yFields },
  ].sort((a, b) => a.label.localeCompare(b.label))
  return <Tabs className="settings-tabs axis-scale-tabs" selectedKey={selected} onSelectionChange={(key) => setSelected(String(key))}>
    <Tabs.ListContainer><Tabs.List aria-label="Ось шкалы">{tabs.map(({ id, label }) => <Tabs.Tab id={id} key={id}><Tabs.Indicator/>{label}</Tabs.Tab>)}</Tabs.List></Tabs.ListContainer>
    {tabs.map(({ id, content }) => panel(id, content))}
  </Tabs>
}
