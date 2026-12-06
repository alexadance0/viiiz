import { resolveCalendarLayout } from '../features/chart-types/heatmap/calendar'
import { useState } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import { MarimekkoOrientationField } from './MarimekkoSettings'
import { panelSourceColumns, panelSourceIds, rememberSourceView, selectPanelSources, setSourcePeriod, sourceFieldLabel, sourceGroups, supportsMetricPeriods } from '../core/dataSources'
import { SourceFieldOptions, SourceMeasureList, SourceName, SourcePeriods, SourceRoleAlignment, ConnectIrregularPoints } from './SourceMeasureList'
import { DualAxisDataMapping } from './DualAxisDataMapping'
import type { ChartConfig, DataTable, DataValue } from '../core/types'
import { slopePositionKey } from '../core/chartScale'
import { repeatedChartCategories } from '../core/chartData'
import { isMapChart, mapPresetForKind, matchMapRows } from '../features/chart-types/map/catalog'
import { isScatterChart, isPairedComparisonChart, isPointComparisonChart, isDistributionChart, isCompositionChart, isMarimekkoChart, isAbsoluteMarimekko } from '../core/chartKinds'
import { SettingsCheckbox } from './SettingsCheckbox'
import { configuredIntervalGroups } from '../features/chart-types/interval/compiler'

interface Props {
  sourceSelection?: boolean
  onAddSource?(): void
  table: DataTable
  numericColumns: string[]
  config: ChartConfig
  onChange(config: ChartConfig): void
  onToggleField(field: string): void
}

const slopePositions = (table: DataTable, field: string) => [...new Map(table.rows.map((row) => [slopePositionKey(row[field]), row[field]])).entries()].sort(([, left], [, right]) => {
  if (left instanceof Date && right instanceof Date) return left.getTime() - right.getTime()
  return typeof left === 'number' && typeof right === 'number' ? left - right : 0
}) as Array<[string, DataValue]>


export function ChartDataMapping(props: Props) {
  const { table, config, onChange, onAddSource } = props
  const groups = sourceGroups(table)
  if (groups.length < 2 && !props.sourceSelection && !onAddSource) return <ChartDataMappingContent {...props}/>
  const hasSourceScope = props.sourceSelection || config.dataSourceIds != null
  const ids = hasSourceScope ? panelSourceIds(table, config) : groups.map((group) => group.id)
  const columns = hasSourceScope ? new Set(panelSourceColumns(table, config)) : null
  const scopedTable = columns ? { ...table, columns: table.columns.filter((column) => columns.has(column)) } : table
  if (scopedTable !== table) rememberSourceView(scopedTable, table)
  const scopedConfig = props.sourceSelection ? { ...config, dataSourceIds: ids } : config
  return <>
    {(groups.length > 1 || onAddSource) && <section className="panel-source-selection" aria-label="Источники графика">
      <header className="panel-source-heading"><strong>Источники графика</strong><span>Выбрано {ids.length}</span></header>
      <div className="panel-source-list">{groups.map((group) => <SettingsCheckbox className="chart-data-checkbox" key={group.id} ariaLabel={`Источник · ${group.name}`} isSelected={ids.includes(group.id)} isDisabled={groups.length === 1} onChange={(selected) => onChange(selectPanelSources(table, config, selected ? [...ids, group.id] : ids.filter((id) => id !== group.id)))}><SourceName name={group.name}/></SettingsCheckbox>)}</div>
      {onAddSource && <button type="button" className="source-add-button button" onClick={onAddSource}><Plus size={15} aria-hidden="true"/>Добавить источник</button>}
      {!ids.length && <small>Выберите источники для этого графика, затем отметьте нужные показатели.</small>}
    </section>}
    {!!ids.length && <ChartDataMappingContent {...props} table={scopedTable} numericColumns={columns ? props.numericColumns.filter((column) => columns.has(column)) : props.numericColumns} config={scopedConfig}/>}
  </>
}

function ChartDataMappingContent({ table, numericColumns, config, onChange, onToggleField }: Props) {
  const [openIntervalGroup, setOpenIntervalGroup] = useState<number | null>(0)
  const options = numericColumns.length ? numericColumns : table.columns
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const calendar = config.kind === 'calendar-heatmap'
  const groups = sourceGroups(table)
  const grouped = groups.length > 1
  const updatePeriod = (next: ChartConfig) => {
    const { xField } = next
    if (xField === config.xField) return onChange(next)
    const source = groups.find((group) => Object.values(group.fields).includes(xField))
    const sourceField = source && Object.keys(source.fields).find((field) => source.fields[field] === xField)
    const positions = source && sourceField ? slopePositions(source.table, sourceField) : slopePositions(table, xField)
    onChange({
      ...next,
      ...(calendar ? { calendarHeatmapLayout: resolveCalendarLayout(table, xField, config.yFields[0] ?? config.yField, config.calendarHeatmapLayout) } : {}),
      ...(config.kind === 'treemap' ? { treemapHiddenCategories: [] } : {}),
      ...(config.kind === 'slope' ? { slopeXValues: positions.length > 1 ? [positions[0][0], positions.at(-1)![0]] : positions.map(([key]) => key) } : {}),
      ...(config.kind === 'indexed-line' ? { indexBaseXValue: positions[0]?.[0] } : {}),
      xAxisTitle: config.xAxisTitle === config.xField ? xField : config.xAxisTitle,
    })
  }
  const selectAxis = (xField: string) => {
    const owner = groups.find((group) => Object.values(group.fields).includes(xField))
    const field = owner && Object.keys(owner.fields).find((column) => owner.fields[column] === xField)
    const next = owner && field && config.seriesMappings && supportsMetricPeriods(config) ? setSourcePeriod(table, config, owner, field) : config
    updatePeriod({ ...next, xField })
  }
  const repeatedCategories = calendar ? [] : repeatedChartCategories(table, config)
  const treemapCategories = config.kind === 'treemap' ? [...new Set(table.rows.map((row) => String(row[config.xField] ?? 'Без категории')))] : []
  const hiddenTreemapCategories = new Set(config.treemapHiddenCategories ?? [])
  const visibleTreemapCategories = treemapCategories.filter((category) => !hiddenTreemapCategories.has(category))
  const toggleTreemapCategory = (category: string, visible: boolean) => {
    const hidden = new Set(hiddenTreemapCategories)
    if (visible) hidden.delete(category)
    else hidden.add(category)
    patch({ treemapHiddenCategories: [...hidden] })
  }
  const select = (label: string, value: string | undefined, onValue: (value: string) => void) =>
    <label>{label}<select value={value ?? ''} onChange={(event) => onValue(event.target.value)}><option value="">Выберите показатель…</option><SourceFieldOptions table={table} columns={options}/></select></label>
  let usesSourceList = false
  const fieldList = (label: string) => { usesSourceList = true; return <div className="chart-data-field" role="group" aria-label={label}>
    {(!grouped || !supportsMetricPeriods(config) || label !== 'Показатели') && <span className="chart-data-field-label">{label}</span>}
    <SourceMeasureList table={table} columns={options} config={config} onChange={updatePeriod} onToggleField={onToggleField}/>
  </div> }

  if (isMapChart(config.kind)) {
    const preset = mapPresetForKind(config.kind), matches = matchMapRows(table, config.xField, preset), { unmatched } = matches
    return <section className="chart-data-section">
      <div className="chart-data-heading"><strong>Данные карты</strong><small>Одна строка — одна территория. Поддерживаются русские и английские названия и коды.</small></div>
      <label>{preset === 'russia' ? 'Регион' : preset === 'usa' ? 'Штат' : 'Страна'}<select value={config.xField} onChange={(event) => patch({ xField: event.target.value })}><SourceFieldOptions table={table} columns={table.columns}/></select></label>
      {select('Показатель для окраски', config.yField, (yField) => patch({ yField, yFields: [yField], seriesField: '' }))}
      <label>Повторяющиеся территории<select value={config.aggregation} onChange={(event) => patch({ aggregation: event.target.value as ChartConfig['aggregation'] })}><option value="none">Без агрегации</option><option value="sum">Сумма</option><option value="average">Среднее</option><option value="min">Минимум</option><option value="max">Максимум</option><option value="count">Количество строк</option></select></label>
      <small>{preset === 'russia' ? 'Например: г. Москва, Свердловская обл., ХМАО — Югра, RU-MOW или код ОКАТО 45000000000.' : preset === 'usa' ? 'Census и BEA: California, CA, US-CA, FIPS 06, GEO_ID 0400000US06 или GeoFIPS 06000.' : 'Our World in Data и World Bank: Germany, DE, DEU, Iran, Islamic Rep. или OWID_KOS для Косово.'}</small>
      {!!matches.totals.length && <div className="chart-aggregation-warning" role="status"><strong>Пропущены общие итоги: {matches.totals.length}</strong><small>{matches.totals.slice(0, 8).join(', ')}. {preset === 'russia' ? 'Итоги по России и федеральным округам' : preset === 'usa' ? 'Итоги по США и статистическим регионам' : 'Итоги по миру, континентам и группам стран'} не окрашивают отдельные территории.</small></div>}
      {!!matches.outside.length && <div className="chart-aggregation-warning" role="status"><strong>За пределами выбранной карты: {matches.outside.length}</strong><small>{matches.outside.slice(0, 8).join(', ')}{matches.outside.length > 8 ? '…' : ''}. Территории распознаны, но их отдельных контуров нет на этой карте. Эти значения не присваиваются соседним или более крупным территориям.</small></div>}
      {!!matches.historical.length && <div className="chart-aggregation-warning" role="status"><strong>Пропущены исторические территории: {matches.historical.length}</strong><small>{matches.historical.slice(0, 8).join(', ')}. Современная карта не переносит их значения на страны-преемники.</small></div>}
      {!!matches.inclusive.length && <div className="chart-aggregation-warning" role="status"><strong>Пропущены итоги областей с автономными округами</strong><small>{matches.inclusive.join(', ')}. На карте автономные округа показаны отдельно. Для оставшейся части области используйте строку «без автономных округов»: ОКАТО 71001000000 для Тюменской или 11001000000 для Архангельской области. Общий показатель не делится автоматически.</small></div>}
      {!!unmatched.length && <div className="chart-aggregation-warning" role="status"><strong>Не найдены на карте: {unmatched.length}</strong><small>{unmatched.slice(0, 8).join(', ')}{unmatched.length > 8 ? '…' : ''}. Эти строки не участвуют в окраске. Проверьте названия или выберите другую карту.</small></div>}
      <SourceRoleAlignment table={table} config={config} onChange={onChange}/>
      <small>Отсутствующее значение отличается от нуля и показывается отдельным цветом.</small>
    </section>
  }

  if (config.kind === 'sankey') return <section className="chart-data-section">
    <div className="chart-data-heading"><strong>Потоки между категориями</strong><small>Одна строка — одна связь. Одинаковые связи суммируются. Нулевые потоки и строки без узлов пропускаются.</small></div>
    <label>Направление потоков<select value={config.sankeyOrientation ?? 'horizontal'} onChange={(event) => patch({ sankeyOrientation: event.target.value === 'vertical' ? 'vertical' : 'horizontal' })}>
      <option value="horizontal">Слева направо</option><option value="vertical">Сверху вниз</option>
    </select></label>
    <label>Откуда<select value={config.xField} onChange={(event) => patch({ xField: event.target.value })}><SourceFieldOptions table={table} columns={table.columns}/></select></label>
    <label>Куда<select value={config.sankeyTargetField ?? ''} onChange={(event) => patch({ sankeyTargetField: event.target.value })}><option value="">Выберите колонку…</option><SourceFieldOptions table={table} columns={table.columns.filter((column) => column !== config.xField)}/></select></label>
    {select('Величина потока', config.yField, (yField) => patch({ yField, yFields: [yField] }))}
    <SourceRoleAlignment table={table} config={config} onChange={onChange}/>
    <small>Названия связывают этапы: узел «Доступны» в колонке «Куда» может стать началом следующего потока в колонке «Откуда».</small>
  </section>

  let measures
  if (isPairedComparisonChart(config.kind)) {
    measures = <div className="chart-role-fields">
      <div><strong>Сравнение двух состояний</strong><small>{config.kind === 'arrow-plot' ? 'Стрелка идёт от начального значения к конечному. Направление показывает рост или падение.' : 'Точки показывают начало и конец, линия — величину изменения.'}</small></div>
      {select('Начальное значение', config.dumbbellStartField, (dumbbellStartField) => patch({ dumbbellStartField: dumbbellStartField || undefined, yFields: [dumbbellStartField, config.dumbbellEndField].filter((field): field is string => Boolean(field)), yField: dumbbellStartField || config.yField }))}
      {select('Конечное значение', config.dumbbellEndField, (dumbbellEndField) => patch({ dumbbellEndField: dumbbellEndField || undefined, yFields: [config.dumbbellStartField, dumbbellEndField].filter((field): field is string => Boolean(field)) }))}
    </div>
  } else if (config.kind === 'range-line' || config.kind === 'step-range-line') {
    const updateBounds = (rangeLowerField?: string, rangeUpperField?: string) => {
      const yFields = [rangeLowerField, rangeUpperField].filter((field): field is string => Boolean(field))
      patch({ rangeLowerField, rangeUpperField, yFields, yField: yFields[0] ?? '' })
    }
    measures = <div className="chart-role-fields">
      <div><strong>Границы диапазона</strong><small>Обе линии остаются видимыми, пространство между ними заполняется.</small></div>
      {select('Верхняя граница', config.rangeUpperField, (rangeUpperField) => updateBounds(config.rangeLowerField, rangeUpperField || undefined))}
      {select('Нижняя граница', config.rangeLowerField, (rangeLowerField) => updateBounds(rangeLowerField || undefined, config.rangeUpperField))}
    </div>
  } else if (config.kind === 'confidence-line') {
    const configured = configuredIntervalGroups(config)
    const groups = configured.length ? configured : [{ main: '', lower: '', upper: '' }]
    const setGroups = (intervalGroups: typeof groups) => {
      const yFields = [...new Set(intervalGroups.flatMap(({ main, lower, upper }) => [main, lower, upper]).filter(Boolean))]
      patch({ intervalGroups, yFields, yField: intervalGroups[0].main || yFields[0] || '' })
    }
    const addGroup = () => {
      const used = new Set(groups.flatMap(({ main, lower, upper }) => [main, lower, upper]))
      const fields = [...options.filter((field) => !used.has(field)), ...options.filter((field) => used.has(field))]
      setGroups([...groups, { main: fields[0] ?? '', lower: fields[1] ?? '', upper: fields[2] ?? '' }])
      setOpenIntervalGroup(groups.length)
    }
    measures = <div className="chart-role-fields">
      <div><strong>Основная линия и интервал</strong></div>
      {groups.map((group, index) => {
        const update = (field: 'main' | 'lower' | 'upper', value: string) => setGroups(groups.map((item, i) => i === index ? { ...item, [field]: value } : item))
        const distinct = new Set([group.main, group.lower, group.upper].filter(Boolean)).size
        const invalidRows = table.rows.filter((row) => {
          const main = row[group.main], lower = row[group.lower], upper = row[group.upper]
          return typeof main === 'number' && typeof lower === 'number' && typeof upper === 'number' && !(lower <= main && main <= upper)
        }).length
        return <details className="interval-data-group" key={index} open={openIntervalGroup === index}>
          <summary onClick={(event) => {
            event.preventDefault()
            setOpenIntervalGroup((current) => current === index ? null : index)
          }}>
            <span>{group.main ? sourceFieldLabel(table, group.main) : `Группа ${index + 1}`}</span>
            <ChevronDown size={14} aria-hidden="true"/>
          </summary>
          <div className="interval-data-fields">
            {select('Основная линия', group.main, (main) => update('main', main))}
            {select('Верхняя граница', group.upper, (upper) => update('upper', upper))}
            {select('Нижняя граница', group.lower, (lower) => update('lower', lower))}
            {group.main && group.lower && group.upper && distinct < 3 ? <small>Основная линия и границы должны быть разными показателями.</small>
              : invalidRows > 0 && <small>Строки, где основная линия выходит за границы, пропускаются: {invalidRows}.</small>}
            {groups.length > 1 && <button type="button" className="button interval-group-action" onClick={() => {
              setGroups(groups.filter((_, i) => i !== index))
              setOpenIntervalGroup(Math.min(index, groups.length - 2))
            }}>Удалить группу</button>}
          </div>
        </details>
      })}
      <button type="button" className="button interval-group-action" onClick={addGroup}>Добавить группу</button>
    </div>
  } else if (config.kind === 'slope') {
    const positions = slopePositions(table, config.xField)
    const selected = config.slopeXValues ?? []
    const formatPosition = (value: typeof positions[number][1]) => value instanceof Date ? value.toLocaleDateString('ru-RU') : String(value ?? 'Пустое значение')
    const togglePosition = (key: string) => {
      const next = selected.includes(key) ? selected.filter((value) => value !== key) : selected.length < 2 ? [...selected, key] : selected
      patch({ slopeXValues: next })
    }
    measures = <>
      <div className="chart-role-fields slope-positions">
        <div><strong>Сравнение двух позиций</strong><small>Выберите начало и конец — на графике останутся только эти две точки.</small></div>
        <div className="slope-position-list" role="group" aria-label="Позиции по оси X">
          {positions.map(([key, value]) => <button type="button" key={key} className={selected.includes(key) ? 'active' : ''} aria-pressed={selected.includes(key)} disabled={!selected.includes(key) && selected.length === 2} onClick={() => togglePosition(key)}><span>{selected.includes(key) ? '✓' : ''}</span>{formatPosition(value)}</button>)}
        </div>
        <small className="slope-position-count">Выбрано: {selected.length} из 2</small>
      </div>
      {fieldList('Ряды данных')}
    </>
  } else if (config.kind === 'waterfall') {
    measures = <div className="chart-role-fields">
      <div><strong>Последовательность изменений</strong><small>Каждое значение прибавляется к предыдущему итогу. В конце появится общий результат.</small></div>
      {select('Изменение', config.yFields[0] ?? config.yField, (yField) => patch({ yField, yFields: [yField], seriesField: '' }))}
    </div>
  } else if (config.kind === 'butterfly') {
    usesSourceList = grouped
    const left = config.butterflyLeftFields?.length ? config.butterflyLeftFields : config.yFields.slice(0, 1)
    const right = config.butterflyRightFields?.length ? config.butterflyRightFields : config.yFields.slice(1, 2)
    const updateSide = (side: 'left' | 'right', field: string, selected: boolean) => {
      const current = side === 'left' ? left : right
      const other = side === 'left' ? right : left
      if (selected && (current.includes(field) || other.includes(field))) return
      const next = selected ? [...current, field] : current.filter((item) => item !== field)
      if (!next.length) return
      const nextLeft = side === 'left' ? next : other
      const nextRight = side === 'right' ? next : other
      const yFields = [...nextLeft, ...nextRight]
      patch({ butterflyLeftFields: nextLeft, butterflyRightFields: nextRight, yFields, yField: yFields[0], seriesField: '' })
    }
    const sideFields = (label: string, side: 'left' | 'right') => {
      const current = side === 'left' ? left : right
      const other = side === 'left' ? right : left
      return <div className="chart-data-field" role="group" aria-label={label}>
        <span className="chart-data-field-label">{label} ({current.length})</span>
        {grouped ? <SourceMeasureList table={table} columns={options} config={config} onChange={onChange} showSourcePeriod={false} selectedFields={current} disabledFields={[...other, ...(current.length === 1 ? current : [])]} onToggleField={(field) => updateSide(side, field, !current.includes(field))}/> : <div className="y-field-list">{options.map((column) => {
          const selected = current.includes(column)
          const disabled = selected ? current.length === 1 : other.includes(column)
          return <SettingsCheckbox className="chart-data-checkbox" isSelected={selected} isDisabled={disabled} onChange={(isSelected) => updateSide(side, column, isSelected)} key={column}>{column}</SettingsCheckbox>
        })}</div>}
      </div>
    }
    measures = <div className="chart-role-fields">
      <div><strong>Стороны сравнения</strong><small>Выберите один или несколько рядов для каждой стороны. Несколько рядов складываются внутри категории.</small></div>
      {sideFields('Левая сторона', 'left')}
      {sideFields('Правая сторона', 'right')}
    </div>
  } else if (isMarimekkoChart(config.kind)) {
    measures = <div className="chart-role-fields">
      <label>Показатель ширины группы<select value={config.marimekkoWidthField ?? ''} onChange={(event) => patch({ marimekkoWidthField: event.target.value || undefined })}>
        <option value="" disabled={config.kind === 'marimekko-absolute'}>{config.kind === 'marimekko-absolute' ? 'Выберите показатель' : 'Сумма значений сегментов'}</option>
        <SourceFieldOptions table={table} columns={numericColumns.filter((column) => column !== config.xField)}/>
      </select></label>
      {config.seriesField ? select('Объём сегмента', config.yFields[0] ?? config.yField, (yField) => patch({ yField, yFields: [yField] })) : fieldList('Сегменты / числовые показатели')}
      <label>Сегменты<select value={config.seriesField} onChange={(event) => patch({ seriesField: event.target.value, ...(event.target.value ? { yFields: [config.yFields[0] ?? config.yField] } : {}) })}><option value="">Названия выбранных показателей</option><SourceFieldOptions table={table} columns={table.columns.filter((column) => column !== config.xField && !config.yFields.includes(column))}/></select></label>
    </div>
  } else if (config.kind === 'bump') {
    measures = <div className="chart-role-fields">
      <div><strong>Участники рейтинга</strong><small>Каждый числовой столбец — отдельный участник. Для длинной таблицы выберите колонку с названиями.</small></div>
      {config.seriesField ? select('Значение', config.yFields[0] ?? config.yField, (yField) => patch({ yField, yFields: [yField] })) : fieldList('Ряды рейтинга')}
      <label>Участник<select value={config.seriesField} onChange={(event) => patch({ seriesField: event.target.value })}><option value="">Названия выбранных показателей</option><SourceFieldOptions table={table} columns={table.columns.filter((column) => column !== config.xField && !config.yFields.includes(column))}/></select></label>
      <label>Данные рейтинга<select value={config.bumpMode ?? 'value'} onChange={(event) => patch({ bumpMode: event.target.value as ChartConfig['bumpMode'] })}><option value="value">Рассчитать места по значениям</option><option value="rank">Готовые места из таблицы</option></select></label>
      {(config.bumpMode ?? 'value') === 'value' && <label>Первое место<select value={config.bumpRankDirection ?? 'desc'} onChange={(event) => patch({ bumpRankDirection: event.target.value as ChartConfig['bumpRankDirection'] })}><option value="desc">Наибольшее значение</option><option value="asc">Наименьшее значение</option></select></label>}
      <small>Первое место сверху. Равные значения делят место: 1, 1, 3. Пропуски не участвуют в расчёте.</small>
    </div>
  } else if (config.kind === 'seasonal-line') {
    measures = <div className="chart-role-fields">
      <div><strong>Один показатель по годам</strong><small>Каждый календарный год станет отдельной линией с месяцами по оси X.</small></div>
      {select('Показатель', config.yFields[0] ?? config.yField, (yField) => patch({ yField, yFields: [yField] }))}
    </div>
  } else if (isCompositionChart(config.kind)) {
    measures = <div className="chart-role-fields"><div><strong>{config.kind === 'waffle' ? 'Доли категорий' : 'Размер секторов'}</strong><small>Один показатель, каждая категория — доля от общей суммы.</small></div>{select('Значение', config.yField, (yField) => patch({ yField, yFields: [yField], seriesField: '' }))}</div>
  } else if (config.kind === 'treemap') {
    measures = <div className="chart-role-fields">
      <div><strong>Размер блоков</strong><small>Площадь каждого блока пропорциональна выбранному положительному значению.</small></div>
      {select('Значение', config.yField, (yField) => patch({ yField, yFields: [yField] }))}
      <label>Как объединять одинаковые ветви<select value={config.aggregation === 'none' ? 'sum' : config.aggregation} onChange={(event) => patch({ aggregation: event.target.value as ChartConfig['aggregation'] })}><option value="sum">Сумма</option><option value="average">Среднее</option><option value="min">Минимум</option><option value="max">Максимум</option><option value="count">Количество строк</option></select></label>
      <label>Подписи значений<select value={config.treemapValueFormat ?? 'absolute'} onChange={(event) => patch({ treemapValueFormat: event.target.value as NonNullable<ChartConfig['treemapValueFormat']> })}><option value="absolute">Абсолютные значения</option><option value="percent">Доля от суммы, %</option></select></label>
    </div>
  } else if (calendar) {
    const layout = config.calendarHeatmapLayout ?? 'weeks'
    measures = <div className="chart-role-fields">
      {select('Показатель', config.yFields[0] ?? config.yField, (yField) => patch({
        yField, yFields: [yField], seriesField: '', calendarHeatmapLayout: resolveCalendarLayout(table, config.xField, yField, layout),
      }))}
      <label>{layout === 'weeks' ? 'Если за день несколько значений' : 'Как объединять значения в ячейке'}<select value={config.aggregation === 'none' ? 'average' : config.aggregation} onChange={(event) => patch({ aggregation: event.target.value as ChartConfig['aggregation'] })}><option value="average">Среднее</option><option value="sum">Сумма</option><option value="min">Минимум</option><option value="max">Максимум</option><option value="count">Количество значений</option></select></label>
      <small>{layout === 'month-days' ? 'Для каждого года строится своя сетка. Несуществующие даты остаются пустыми.'
        : layout === 'month-years' ? 'Строки идут от новых лет к старым. Подойдут даты с точностью до дня или месяца, например 2024-02.'
        : 'Каждая ячейка — день. Неделя начинается в понедельник. Дни без значений получают отдельный цвет.'}</small>
    </div>
  } else if (config.kind === 'heatmap') {
    measures = <div className="chart-role-fields">
      <div><strong>Ряды тепловой карты</strong><small>Каждый выбранный числовой столбец станет отдельной горизонтальной строкой.</small></div>
      {fieldList('Показатели')}
    </div>
  } else if (isDistributionChart(config.kind)) {
    measures = <div className="chart-role-fields">
      <div><strong>Распределяемые показатели</strong><small>Выберите profit, orders и другие числовые столбцы — каждый станет отдельным распределением.</small></div>
      {fieldList('Показатели')}
      <label>Разбить цветом по категории<select value={config.distributionGroupField ?? ''} onChange={(event) => {
        const distributionGroupField = event.target.value || undefined
        const categoryLanes = config.kind === 'raincloud' || config.kind === 'ridgeline'
        patch({ distributionGroupField, distributionLayoutMode: distributionGroupField && categoryLanes ? 'categories' : 'measures', ...(distributionGroupField ? { showLegend: !categoryLanes } : {}) })
      }}><option value="">Не разбивать — сравнить показатели</option><SourceFieldOptions table={table} columns={table.columns.filter((column) => !config.yFields.includes(column))}/></select></label>
      <small>Каждая строка остаётся отдельным наблюдением, без агрегации.</small>
    </div>
  } else if (config.kind === 'dual-axis') {
    if (!config.seriesField) usesSourceList = true
    measures = <DualAxisDataMapping table={table} numericColumns={numericColumns} config={config} onChange={onChange}/>
  } else {
    measures = fieldList('Показатели')
  }

  const groupedPeriods = grouped && usesSourceList && supportsMetricPeriods(config)
  const legacySinglePeriod = !grouped && supportsMetricPeriods(config) && config.yFields.some((alias) => {
    const saved = config.seriesMappings?.[alias]?.xField
    return saved && saved !== config.xField && table.columns.includes(saved)
  })
  const axisLabel = calendar ? 'Дата' : config.kind === 'treemap' || isCompositionChart(config.kind) ? 'Категория' : isMarimekkoChart(config.kind) ? 'Группы' : isPointComparisonChart(config.kind) ? 'Категории' : isScatterChart(config.kind) ? 'X / горизонтальная ось' : 'Период / ось X'
  return <section className="chart-data-section">
    {(config.kind !== 'dual-axis' || groupedPeriods) && <div className="chart-data-heading"><strong>Данные графика</strong>{!groupedPeriods && <small>Назначьте столбцам понятные роли</small>}</div>}
    {!isDistributionChart(config.kind) && !groupedPeriods && <label>{axisLabel}<select value={legacySinglePeriod ? '' : config.xField} onChange={(event) => selectAxis(event.target.value)}>
      {legacySinglePeriod && <option value="" disabled>Задан у показателей</option>}
      <SourceFieldOptions table={table} columns={table.columns}/>
    </select></label>}
    {groupedPeriods && (config.kind === 'dual-axis' || config.kind === 'butterfly') && <SourcePeriods table={table} config={config} onChange={updatePeriod}/>}
    {config.kind === 'treemap' && !!treemapCategories.length && <div className="chart-data-field" role="group" aria-label="Категории Treemap">
      <span className="chart-data-field-label">Какие категории показывать ({visibleTreemapCategories.length} из {treemapCategories.length})</span>
      <div className="y-field-list">{treemapCategories.map((category) => {
        const visible = !hiddenTreemapCategories.has(category)
        return <SettingsCheckbox className="chart-data-checkbox" isSelected={visible} isDisabled={visible && visibleTreemapCategories.length === 1} onChange={(isVisible) => toggleTreemapCategory(category, isVisible)} key={category}>{category}</SettingsCheckbox>
      })}</div>
    </div>}
    {config.kind === 'treemap' && <div className="chart-role-fields">
      <div><strong>Вложенность</strong><small>Подкатегория необязательна. Без неё будет один уровень блоков.</small></div>
      <label>Подкатегория<select value={config.treemapSubcategoryField ?? ''} onChange={(event) => patch({ treemapSubcategoryField: event.target.value || undefined })}><option value="">Без подкатегорий</option><SourceFieldOptions table={table} columns={table.columns.filter((column) => column !== config.xField && column !== config.yField)}/></select></label>
    </div>}
    {measures}
    <ConnectIrregularPoints table={table} config={config} onChange={onChange}/>
    {!usesSourceList && <SourceRoleAlignment table={table} config={config} onChange={onChange}/>}
    {isMarimekkoChart(config.kind) && <>
      <MarimekkoOrientationField config={config} patch={patch}/>
      <small>{isAbsoluteMarimekko(config) ? 'Длина сегмента показывает исходное значение.' : 'Длина сегмента показывает его долю в сумме значений группы.'} Группы без положительной ширины скрываются.</small>
    </>}
    {config.kind === 'connected-scatter' && <div className="chart-role-fields">
      <div><strong>Порядок соединения точек</strong><small>Линия соединяет точки каждой группы отдельно. Порядок может отличаться от значений X.</small></div>
      <label>Порядок точек<select value={config.scatterOrderField ?? ''} onChange={(event) => patch({ scatterOrderField: event.target.value || undefined })}><option value="">Как строки в таблице</option><SourceFieldOptions table={table} columns={table.columns}/></select></label>
      <label>Направление порядка<select value={config.scatterOrderDirection ?? 'asc'} onChange={(event) => patch({ scatterOrderDirection: event.target.value as ChartConfig['scatterOrderDirection'] })}><option value="asc">По возрастанию</option><option value="desc">По убыванию</option></select></label>
    </div>}
    {config.kind !== 'treemap' && !!repeatedCategories.length && <div className="chart-aggregation-warning" role="status">
      <div><strong>Для одного X найдено несколько значений</strong><small>Совпадений: {repeatedCategories.length}. Выберите, как объединить их в одну точку.</small></div>
      <label>Способ агрегации<select aria-label="Способ агрегации повторяющихся X" value={config.aggregation} onChange={(event) => patch({ aggregation: event.target.value as ChartConfig['aggregation'] })}><option value="none" disabled>Выберите способ…</option><option value="sum">Сумма</option><option value="average">Среднее</option><option value="min">Минимум</option><option value="max">Максимум</option><option value="count">Количество</option></select></label>
    </div>}
    {config.kind === 'indexed-line' && <div className="chart-role-fields">
      <div><strong>Базовая позиция</strong><small>Значение каждого ряда здесь будет принято за 100.</small></div>
      <label>Дата / период<select value={config.indexBaseXValue ?? ''} onChange={(event) => patch({ indexBaseXValue: event.target.value })}>{slopePositions(table, config.xField).map(([key, value]) => <option value={key} key={key}>{value instanceof Date ? value.toLocaleDateString('ru-RU') : String(value ?? '')}</option>)}</select></label>
    </div>}
    {config.kind === 'bubble' && <div className="chart-role-fields">
      <div><strong>Размер пузырьков</strong><small>Чем больше значение, тем крупнее точка на графике.</small></div>
      {select('Размер точек', config.scatterSizeField, (scatterSizeField) => patch({ scatterSizeField: scatterSizeField || undefined }))}
    </div>}
  </section>
}
