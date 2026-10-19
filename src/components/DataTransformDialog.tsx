import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { UNSAFE_PortalProvider } from 'react-aria/PortalProvider'
import { X, ArrowRight, TriangleAlert, Check } from 'lucide-react'
import { filterTimeRange, transformEconomicSeries, type FrequencyAggregation, type UnitTransform } from '../core/economicTransform'
import { addDerivedTimeSeries, fillTimeGaps, type DerivedOptions, type GapFillMethod } from '../core/timeSeriesTransform'
import { FilterControls, FormulaControls } from './GeneralTransformControls'
import { addFormulaColumn, filterTable, newFilterRule } from '../core/tableTransforms'
import { groupingColumns } from '../core/dataQuality'
import type { ColumnType, DataRow, DataTable, DataValue, TimeFrequency } from '../core/types'
import { NumberInput } from './NumberInput'
import { DateControl } from './PickerControls'
import './DataTransformDialog.css'

interface Props { table: DataTable; types: Record<string, ColumnType>; initialColumn?: string; initialOperation?: Operation; onApply(table: DataTable, label: string): void; onClose(): void }
type Operation = 'filter' | 'formula' | 'aggregate' | 'change' | 'index' | 'fill' | 'smooth' | 'range'
const operations: Array<[Operation, string]> = [['filter', 'Фильтровать строки'], ['formula', 'Вычислить столбец'], ['aggregate', 'Объединить по периодам'], ['change', 'Рассчитать изменение'], ['index', 'Привести к индексу'], ['fill', 'Заполнить пропуски'], ['smooth', 'Сгладить ряд'], ['range', 'Выбрать диапазон дат']]
const descriptions: Record<Operation, string> = {
  filter: 'Оставьте нужные категории и значения. Можно сочетать несколько условий.',
  formula: 'Рассчитайте новый показатель из числовых столбцов: например, прибыль или долю в процентах.',
  aggregate: 'Соберите наблюдения в более крупные периоды. Для каждого показателя можно выбрать свой расчёт.',
  change: 'Сравните показатель с предыдущим периодом или тем же периодом прошлого года.',
  index: 'Примите значение на выбранную дату за 100 и сравните динамику разных рядов.',
  fill: 'Добавьте отсутствующие периоды или восстановите пустые значения в существующих строках.',
  smooth: 'Уменьшите краткосрочные колебания, сохранив общую динамику ряда.',
  range: 'Оставьте в таблице наблюдения за выбранный период. Границы включаются в диапазон.',
}
const units: Array<[UnitTransform, string]> = [['percent-change', 'К предыдущему периоду, %'], ['change', 'К предыдущему периоду, в числах'], ['percent-year', 'К тому же периоду прошлого года, %'], ['change-year', 'К тому же периоду прошлого года, в числах']]
const advancedUnits: Array<[UnitTransform, string]> = [['annual-rate', 'Темп изменения в годовом выражении, %'], ['continuous-rate', 'Непрерывный темп изменения, %'], ['continuous-annual-rate', 'Непрерывный годовой темп, %'], ['log', 'Натуральный логарифм']]
const frequencies: Array<[Exclude<TimeFrequency, 'irregular'>, string]> = [['daily', 'Дни'], ['weekly', 'Недели'], ['monthly', 'Месяцы'], ['quarterly', 'Кварталы'], ['semiannual', 'Полугодия'], ['annual', 'Годы']]
const frequencyOrder = ['daily', 'weekly', 'monthly', 'quarterly', 'semiannual', 'annual']
const aggregations: Array<[FrequencyAggregation, string]> = [['average', 'Среднее'], ['sum', 'Сумма'], ['end', 'Последнее'], ['start', 'Первое'], ['min', 'Минимум'], ['max', 'Максимум']]
const fillMethods: Array<[GapFillMethod, string, string]> = [['linear', 'Между соседними значениями', 'Плавное изменение между двумя известными наблюдениями.'], ['forward', 'Предыдущее значение', 'Последнее известное наблюдение переносится вперёд.'], ['seasonal', 'Аналогичный сезон', 'Известное значение прошлого цикла: например, того же месяца год назад.'], ['empty', 'Оставить значения пустыми', 'Только добавляет даты; значения не восстанавливаются.']]
const iso = (date?: Date) => date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : ''
const format = (value: DataValue | undefined) => value instanceof Date ? value.toLocaleDateString('ru-RU') : typeof value === 'number' ? value.toLocaleString('ru-RU', { maximumFractionDigits: 3 }) : value == null || value === '' ? '—' : typeof value === 'boolean' ? value ? 'Да' : 'Нет' : String(value)
const rowKey = (row: DataRow, time: string, groups: string[]) => JSON.stringify([row[time] instanceof Date ? row[time].getTime() : row[time], ...groups.map((field) => row[field])])

export function DataTransformDialog({ table, types, initialColumn, initialOperation, onApply, onClose }: Props) {
  const dates = table.columns.filter((field) => types[field] === 'date')
  const numeric = table.columns.filter((field) => types[field] === 'number')
  const categories = table.columns.filter((field) => types[field] === 'text' || types[field] === 'boolean')
  const [mobilePreview, setMobilePreview] = useState(false)
  const [operation, setOperation] = useState<Operation>(initialOperation ?? (dates.length ? 'change' : 'filter'))
  const [timeColumn, setTimeColumn] = useState(dates.includes(initialColumn ?? '') ? initialColumn! : dates[0] ?? '')
  const [valueColumn, setValueColumn] = useState(numeric.includes(initialColumn ?? '') ? initialColumn! : numeric[0] ?? '')
  const [groups, setGroups] = useState(() => groupingColumns(table, types, dates.includes(initialColumn ?? '') ? initialColumn! : dates[0] ?? ''))
  const [rules, setRules] = useState(() => { const column = initialColumn ?? categories[0] ?? numeric[0] ?? table.columns[0]; return [newFilterRule(column, types[column])] })
  const [match, setMatch] = useState<'all' | 'any'>('all')
  const [expression, setExpression] = useState('')
  const general = operation === 'filter' || operation === 'formula'
  const widePreview = ['aggregate', 'range', 'filter', 'formula'].includes(operation)
  const [methods, setMethods] = useState<Record<string, FrequencyAggregation>>(() => Object.fromEntries(numeric.map((field) => [field, 'average'])))
  const profile = table.timeProfiles?.[timeColumn]
  const sourceIndex = frequencyOrder.indexOf(profile?.frequency ?? '')
  const [frequency, setFrequency] = useState<Exclude<TimeFrequency, 'irregular'>>('annual')
  const [unitsValue, setUnitsValue] = useState<UnitTransform>('percent-change')
  const [indexDate, setIndexDate] = useState(() => iso(table.rows.map((row) => row[dates.includes(initialColumn ?? '') ? initialColumn! : dates[0]]).filter((value): value is Date => value instanceof Date && Number.isFinite(value.getTime())).sort((a, b) => a.getTime() - b.getTime())[0]))
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [insertPeriods, setInsertPeriods] = useState(true)
  const [fillExisting, setFillExisting] = useState(true)
  const [fillMethod, setFillMethod] = useState<GapFillMethod>('linear')
  const [smoothMethod, setSmoothMethod] = useState<DerivedOptions['method']>('moving-average')
  const [alignment, setAlignment] = useState<'centered' | 'trailing'>('trailing')
  const [window, setWindow] = useState(3)
  const [replace, setReplace] = useState(false)
  const [customName, setCustomName] = useState<string | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { body.current?.scrollTo({ top: 0 }) }, [mobilePreview, operation])
  const name = customName ?? (operation === 'formula' ? 'Результат расчёта' : `${valueColumn} — ${operation === 'index' ? 'индекс' : operation === 'smooth' ? smoothMethod === 'moving-average' ? `среднее за ${window} периодов` : 'без сезонности' : [...units, ...advancedUnits].find(([id]) => id === unitsValue)?.[1].toLowerCase() ?? 'изменение'}`)
  const outputField = operation === 'aggregate' ? Object.keys(methods)[0] ?? '' : (operation === 'formula' || (['change', 'index', 'smooth'].includes(operation) && !replace)) ? name.trim() : valueColumn
  const preview = useMemo(() => {
    try {
      if (operation === 'filter') {
        const next = filterTable(table, types, rules, match)
        if (next === table) throw new Error('Все строки уже подходят под условия. Уточните фильтр')
        return { table: next, label: `Отфильтрованы строки: ${table.rows.length} → ${next.rows.length}`, summary: `Останется строк: ${next.rows.length} из ${table.rows.length}. Исключено: ${table.rows.length - next.rows.length}. Все столбцы сохранятся.` }
      }
      if (operation === 'formula') {
        const result = addFormulaColumn(table, types, expression, name)
        const { missing, zero, overflow, domain } = result.counts
        if (missing + zero + overflow + domain === table.rows.length) throw new Error(`Ни для одной строки не удалось рассчитать значение. Пустых или нечисловых исходных значений: ${missing}; делений на ноль: ${zero}; слишком больших результатов: ${overflow}; недопустимых корней или степеней: ${domain}.`)
        return { table: result.table, label: `Создан столбец «${name.trim()}»: ${expression}`, summary: `Рассчитано: ${table.rows.length - missing - zero - overflow - domain} из ${table.rows.length}.` + (missing ? ` Пустые или нечисловые исходные значения: ${missing}.` : '') + (zero ? ` Деление на ноль: ${zero}.` : '') + (overflow ? ` Слишком большой результат: ${overflow}.` : '') + (domain ? ` Недопустимый корень или степень: ${domain}. Квадратный корень требует неотрицательного числа, а отрицательное основание — целой степени.` : '') }
      }
      if (!timeColumn || (operation !== 'range' && !valueColumn)) throw new Error('Выберите столбец с датой и числовой показатель. Типы можно исправить в таблице.')
      if (operation === 'range') {
        if (!start && !end) throw new Error('Укажите начало или окончание диапазона')
        const next = filterTimeRange(table, timeColumn, start, end)
        if (next.rows.length === table.rows.length) throw new Error('Все наблюдения уже входят в выбранный диапазон')
        return { table: next, label: `Выбран диапазон ${start || 'начала'} — ${end || 'конца'}`, summary: `${table.rows.length} строк → ${next.rows.length}. Остальные наблюдения будут исключены.` }
      }
      if (operation === 'fill') {
        if (!insertPeriods && !fillExisting) throw new Error('Выберите, какие пропуски обработать')
        if (fillMethod === 'empty' && !insertPeriods) throw new Error('Для добавления дат включите отсутствующие периоды')
        const result = fillTimeGaps(table, types, { timeColumn, valueColumn, method: fillMethod, groupColumns: groups, insertPeriods, fillExisting })
        if (!result.inserted && !result.filled) throw new Error('Нет пропусков, которые можно обработать выбранным методом')
        return { table: result.table, label: `«${valueColumn}»: добавлено периодов ${result.inserted}, восстановлено значений ${result.filled}`, summary: `Добавлено периодов: ${result.inserted}. Восстановлено значений: ${result.filled}. Другие показатели в новых строках остаются пустыми.` }
      }
      if (operation === 'smooth') {
        const next = addDerivedTimeSeries(table, types, { timeColumn, valueColumn, name: replace ? valueColumn : name.trim(), method: smoothMethod, window, alignment, groupColumns: groups, replace })
        if (!next.rows.some((row) => typeof row[replace ? valueColumn : name.trim()] === 'number')) throw new Error('Недостаточно наблюдений для выбранного размера окна')
        return { table: next, label: `«${valueColumn}»: ${smoothMethod === 'moving-average' ? 'скользящее среднее' : 'сезонная корректировка'}`, summary: alignment === 'trailing' && smoothMethod === 'moving-average' ? `Окно: ${window} периодов, включая текущий. Первые ${window - 1} периода каждого ряда будут без рассчитанных значений.` : 'Расчёт использует соседние периоды. На краях и рядом с пустыми значениями результат может отсутствовать.' }
      }
      const next = transformEconomicSeries(table, { timeColumn, valueColumn, units: operation === 'aggregate' ? 'level' : operation === 'index' ? 'index' : unitsValue, frequency: operation === 'aggregate' ? frequency : 'original', aggregation: 'average', aggregations: operation === 'aggregate' ? methods : undefined, indexDate, groupColumns: groups, outputColumn: operation !== 'aggregate' && !replace ? name.trim() : undefined })
      if (operation === 'aggregate') {
        if (frequency === profile?.frequency && next.rows.length === table.rows.length) throw new Error('Выберите более крупный период: объединять наблюдения не требуется')
        return { table: next, label: `Объединены наблюдения: ${frequencies.find(([id]) => id === frequency)?.[1].toLowerCase()}`, summary: `${table.rows.length} наблюдений → ${next.rows.length} периодов. Сохранятся дата, группы и выбранные показатели.` }
      }
      const field = replace ? valueColumn : name.trim()
      if (replace && next.rows.every((row, index) => row[field] === table.rows[index][valueColumn])) throw new Error('Выбранный расчёт не изменит значения')
      const missing = next.rows.filter((row) => row[field] == null).length
      if (missing === next.rows.length) throw new Error('Нет наблюдений для выбранного сравнения. Проверьте периодичность и наличие исходных значений')
      return { table: next, label: `${replace ? 'Изменён' : 'Создан'} столбец «${field}»`, summary: operation === 'index' ? `Значение в базовом периоде = 100.${missing ? ` Не рассчитано: ${missing}.` : ''}` : `Не рассчитано значений: ${missing}. Причина — отсутствует сравниваемый период, исходное значение или допустимая база расчёта.` }
    } catch (cause) { return { error: cause instanceof Error ? cause.message : 'Не удалось рассчитать результат' } }
  }, [table, types, operation, timeColumn, valueColumn, start, end, insertPeriods, fillExisting, fillMethod, groups, smoothMethod, name, window, alignment, replace, frequency, methods, indexDate, unitsValue, profile, rules, match, expression])
  const sourceRows = useMemo(() => new Map(table.rows.map((row) => [rowKey(row, timeColumn, groups), row])), [table, timeColumn, groups])
  const previewRows = useMemo(() => {
    if (!preview.table) return []
    const rows = preview.table.rows
    if (widePreview) return rows.slice(0, 8)
    const indices = new Set<number>(rows.slice(0, 2).map((_, index) => index))
    for (let index = 0; index < rows.length && indices.size < 8; index++) {
      const row = rows[index], source = sourceRows.get(rowKey(row, timeColumn, groups))
      if (typeof row[outputField] === 'number' && row[outputField] !== source?.[valueColumn]) indices.add(index)
    }
    for (let index = 0; index < rows.length && indices.size < 8; index++) indices.add(index)
    return [...indices].sort((a, b) => a - b).map((index) => rows[index])
  }, [preview.table, sourceRows, timeColumn, groups, outputField, valueColumn, widePreview])
  const previewColumns = preview.table?.columns.filter((field) => general || (field !== timeColumn && !groups.includes(field))) ?? []
  const displayedColumns = operation === 'formula' ? [outputField, ...previewColumns.filter((field) => field !== outputField)] : previewColumns
  const droppedColumns = operation === 'aggregate' && preview.table ? table.columns.filter((field) => !preview.table!.columns.includes(field)) : []
  const dismiss = () => { dialog.current?.close(); onClose() }
  useEffect(() => {
    const element = dialog.current!
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'; element.showModal()
    return () => { element.close(); document.body.style.overflow = overflow }
  }, [])
  const chooseOperation = (next: Operation) => { setOperation(next); setCustomName(null); setMobilePreview(false) }
  const chooseTime = (field: string) => {
    setTimeColumn(field)
    setIndexDate(iso(table.rows.map((row) => row[field]).filter((value): value is Date => value instanceof Date && Number.isFinite(value.getTime())).sort((a, b) => a.getTime() - b.getTime())[0]))
  }
  return <dialog ref={dialog} className="data-transform-dialog" aria-labelledby="transform-dialog-title" onCancel={(event) => { event.preventDefault(); dismiss() }} onKeyDown={(event) => event.stopPropagation()} onClick={(event) => {
    if (event.target !== event.currentTarget) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss()
  }}>
    <header><div><h2 id="transform-dialog-title">Преобразовать данные</h2><p>Выберите задачу и проверьте результат перед применением.</p></div><button type="button" className="transform-close" onClick={dismiss} aria-label="Закрыть"><X size={20}/></button></header>
    <nav className="transform-operations" aria-label="Преобразования данных">{operations.map(([id, title]) => <button key={id} type="button" autoFocus={id === operation} aria-pressed={id === operation} onClick={() => chooseOperation(id)}>{title}</button>)}</nav>
    <div className="transform-mobile-navigation"><Field label="Что сделать"><select value={operation} onChange={(event) => chooseOperation(event.target.value as Operation)}>{operations.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></Field><div><button type="button" aria-pressed={!mobilePreview} onClick={() => setMobilePreview(false)}>Параметры</button><button type="button" aria-pressed={mobilePreview} onClick={() => setMobilePreview(true)}>Результат</button></div></div>
    {/* Calendar overlays must remain inside the native modal top layer. */}
    <UNSAFE_PortalProvider getContainer={() => dialog.current}><div ref={body} className={`data-transform-body${mobilePreview ? ' mobile-preview' : ''}`}>
      <section className="transform-controls" aria-label="Параметры преобразования">
        <h3>{operations.find(([id]) => id === operation)?.[1]}</h3><p className="transform-description">{descriptions[operation]}</p>
        {!general && <Field label="Столбец с датой"><select value={timeColumn} onChange={(event) => chooseTime(event.target.value)}>{!dates.length && <option value="">Нет столбцов с датой</option>}{dates.map((field) => <option key={field}>{field}</option>)}</select></Field>}
        {!general && profile && <p className="transform-context">Исходная периодичность: <strong>{profile.label.toLowerCase()}</strong></p>}
        {!general && operation !== 'aggregate' && operation !== 'range' && <Field label="Показатель"><select value={valueColumn} onChange={(event) => { setValueColumn(event.target.value); setCustomName(null) }}>{!numeric.length && <option value="">Нет числовых столбцов</option>}{numeric.map((field) => <option key={field}>{field}</option>)}</select></Field>}
        {operation === 'filter' && <FilterControls table={table} types={types} rules={rules} match={match} onRulesChange={setRules} onMatchChange={setMatch}/>}
        {operation === 'formula' && <FormulaControls numeric={numeric} expression={expression} name={name} onExpressionChange={setExpression} onNameChange={setCustomName}/>}
        {operation === 'aggregate' && <>
          <Field label="Объединить в"><select value={frequency} onChange={(event) => setFrequency(event.target.value as typeof frequency)}>{frequencies.map(([id, label], index) => <option key={id} value={id} disabled={sourceIndex >= 0 && index < sourceIndex}>{label}</option>)}</select></Field>
          <fieldset className="transform-measures"><legend>Показатели и методы расчёта</legend>{numeric.map((field) => <div key={field}><label><input type="checkbox" checked={field in methods} onChange={(event) => setMethods((current) => { const next = { ...current }; if (event.target.checked) next[field] = 'average'; else delete next[field]; return next })}/><span>{field}</span></label><select aria-label={`Метод для ${field}`} disabled={!(field in methods)} value={methods[field] ?? 'average'} onChange={(event) => setMethods({ ...methods, [field]: event.target.value as FrequencyAggregation })}>{aggregations.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>)}</fieldset>
          <p className="transform-context">Пустые значения не участвуют в расчёте. Полностью пустой период останется пустым.</p>
        </>}
        {operation === 'change' && <>
          <Field label="Расчёт показателя"><select value={unitsValue} onChange={(event) => setUnitsValue(event.target.value as UnitTransform)}>{units.map(([id, label]) => <option key={id} value={id}>{label}</option>)}{advancedUnits.filter(([id]) => id === unitsValue).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
          <details className="transform-additional"><summary>Дополнительные расчёты</summary><div>{advancedUnits.map(([id, label]) => <label className="transform-radio" key={id}><input type="radio" name="advanced-calculation" checked={unitsValue === id} onChange={() => setUnitsValue(id)}/>{label}</label>)}<p>Логарифм и непрерывные темпы требуют положительных значений. Годовое выражение предполагает сохранение текущего темпа.</p></div></details>
          {profile?.frequency === 'weekly' && ['change-year', 'percent-year'].includes(unitsValue) && <p className="transform-context">Для недельных данных сравнение идёт с периодом 52 недели назад.</p>}
        </>}
        {operation === 'index' && <Field label="Базовая дата — значение 100"><DateControl label="Базовая дата индекса" value={indexDate} onChange={setIndexDate}/></Field>}
        {operation === 'range' && <><Field label="С даты"><DateControl label="Начало диапазона" value={start} onChange={setStart}/></Field><Field label="По дату"><DateControl label="Окончание диапазона" value={end} onChange={setEnd}/></Field></>}
        {operation === 'fill' && <>
          <fieldset className="transform-checks"><legend>Что обработать</legend><label><input type="checkbox" checked={insertPeriods} onChange={(event) => setInsertPeriods(event.target.checked)}/>Отсутствующие периоды — добавить строки</label><label><input type="checkbox" checked={fillExisting} disabled={fillMethod === 'empty'} onChange={(event) => setFillExisting(event.target.checked)}/>Пустые значения — восстановить ячейки</label></fieldset>
          <fieldset className="transform-methods"><legend>Способ заполнения</legend>{fillMethods.map(([id, title, text]) => <label key={id} className={fillMethod === id ? 'selected' : ''}><input type="radio" name="fill-method" checked={fillMethod === id} onChange={() => setFillMethod(id)}/><span><strong>{title}</strong><small>{text}</small></span></label>)}</fieldset>
          <p className="transform-context">Восстановленные ячейки будут отмечены в таблице. Интерполяция не продлевает ряд за границы известных значений.{profile?.frequency === 'daily' ? ' Если все наблюдения приходятся на будни, выходные не добавляются.' : ''}</p>
        </>}
        {operation === 'smooth' && <>
          {smoothMethod === 'moving-average' ? <><Field label="Размер окна, периодов"><NumberInput aria-label="Размер окна" min="2" max="99" value={window} onValueChange={setWindow}/></Field><Field label="Расположение окна"><select value={alignment} onChange={(event) => setAlignment(event.target.value as typeof alignment)}><option value="trailing">Предыдущие периоды и текущий</option><option value="centered">С центром в текущем периоде</option></select></Field><p className="transform-context">{alignment === 'trailing' ? 'Используются только текущие и прошлые наблюдения.' : 'Используются также будущие наблюдения. На обоих краях результат может отсутствовать.'}</p></> : <p className="transform-context">Выбрана {smoothMethod === 'seasonal-additive' ? 'аддитивная' : 'мультипликативная'} сезонная корректировка.</p>}
          <details className="transform-additional"><summary>Сезонная корректировка</summary><div><Field label="Метод"><select value={smoothMethod} onChange={(event) => setSmoothMethod(event.target.value as typeof smoothMethod)}><option value="moving-average">Скользящее среднее</option><option value="seasonal-additive">Аддитивная: колебания постоянной величины</option><option value="seasonal-multiplicative">Мультипликативная: колебания растут с уровнем</option></select></Field><p>Базовая классическая декомпозиция. Нужны минимум два полных цикла и последовательные периоды без повторов.</p></div></details>
        </>}
        {!general && operation !== 'range' && categories.length > 0 && <fieldset className="transform-checks transform-grouping"><legend>Рассчитывать отдельно по</legend>{categories.map((field) => <label key={field}><input type="checkbox" checked={groups.includes(field)} onChange={(event) => setGroups(event.target.checked ? [...groups, field] : groups.filter((group) => group !== field))}/>{field}</label>)}<p>{groups.length ? `Независимые ряды: ${groups.join(', ')}.` : 'Все наблюдения рассматриваются как один ряд.'}</p></fieldset>}
        {['change', 'index', 'smooth'].includes(operation) && <fieldset className="transform-output"><legend>Сохранение результата</legend><label className="transform-radio"><input type="radio" name="output-mode" checked={!replace} onChange={() => setReplace(false)}/>Создать новый столбец</label><label className="transform-radio"><input type="radio" name="output-mode" checked={replace} onChange={() => setReplace(true)}/>Заменить выбранный показатель</label>{!replace && <Field label="Название нового столбца"><input value={name} onChange={(event) => setCustomName(event.target.value)}/></Field>}<p>{replace ? `Будут заменены значения «${valueColumn}». Изменение можно отменить.` : 'Исходный показатель сохранится.'}</p></fieldset>}
      </section>
      <section className="transform-preview" aria-label="Предпросмотр результата"><div className="transform-preview-heading"><h3>Предпросмотр</h3>{preview.table && <span><Check size={14}/>Готово к применению</span>}</div>
        {preview.error ? <div className="transform-preview-empty" role="status"><TriangleAlert size={22}/><p>{preview.error}</p><small>Таблица изменится только после применения.</small></div> : preview.table && <>
          <p className="transform-result-summary" role="status" aria-live="polite">{preview.summary}</p>
          {!general && operation !== 'range' && <SeriesPreview comparable={['smooth', 'fill', 'aggregate'].includes(operation)} source={table} result={preview.table} timeColumn={timeColumn} sourceField={operation === 'aggregate' ? outputField : valueColumn} outputField={outputField} groups={groups}/>}
          {droppedColumns.length > 0 && <p className="transform-impact"><TriangleAlert size={15}/><span>В итоговую таблицу не войдут: <strong>{droppedColumns.join(', ')}</strong>. Добавьте нужные числовые показатели выше.</span></p>}
          <div className="transform-preview-table"><table><thead><tr>{(!general ? groups : []).map((field) => <th key={field}>{field}</th>)}{!general && <th>{timeColumn}</th>}{widePreview ? displayedColumns.map((field) => <th key={field}>{field}</th>) : <><th>Было</th><th>Станет</th></>}</tr></thead><tbody>{previewRows.map((row, index) => <tr key={index}>{(!general ? groups : []).map((field) => <td key={field} className={field === outputField && operation === 'formula' ? 'transform-result-cell' : undefined}>{format(row[field])}</td>)}{!general && <td>{format(row[timeColumn])}</td>}{widePreview ? displayedColumns.map((field) => <td key={field} className={field === outputField && operation === 'formula' ? 'transform-result-cell' : undefined}>{format(row[field])}</td>) : <><td>{format(sourceRows.get(rowKey(row, timeColumn, groups))?.[valueColumn])}</td><td className="transform-result-cell">{format(row[operation === 'range' ? valueColumn : outputField])}</td></>}</tr>)}</tbody></table></div>
          <p className="transform-context">Показано {previewRows.length} строк результата из {preview.table.rows.length.toLocaleString('ru-RU')}.{preview.table.rows.some((row) => row[outputField] == null) && operation !== 'range' && operation !== 'filter' ? ' «—» означает, что значение не рассчитано.' : ''}</p>
        </>}
      </section>
    </div></UNSAFE_PortalProvider>
    <footer><span>Изменение попадёт в историю. Его можно отменить.</span><div><button type="button" className="button" onClick={dismiss}>Отмена</button><button type="button" className="button primary" disabled={!preview.table} onClick={() => { if (preview.table && preview.label) { dialog.current?.close(); onApply(preview.table, preview.label) } }}>{operation === 'filter' ? 'Оставить строки' : operation === 'formula' ? 'Создать столбец' : operation === 'aggregate' ? 'Объединить периоды' : operation === 'range' ? 'Оставить диапазон' : operation === 'fill' ? 'Обработать пропуски' : replace ? 'Заменить значения' : 'Создать столбец'}<ArrowRight size={15}/></button></div></footer>
  </dialog>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="transform-input"><span>{label}</span>{children}</label> }

function SeriesPreview({ comparable, source, result, timeColumn, sourceField, outputField, groups }: { comparable: boolean; source: DataTable; result: DataTable; timeColumn: string; sourceField: string; outputField: string; groups: string[] }) {
  const first = result.rows[0]
  const groupKey = (row: DataRow) => JSON.stringify(groups.map((field) => row[field]))
  const selectedGroup = first ? groupKey(first) : ''
  const extract = (table: DataTable, field: string) => table.rows.filter((row) => groupKey(row) === selectedGroup && row[timeColumn] instanceof Date).map((row) => ({ time: (row[timeColumn] as Date).getTime(), value: typeof row[field] === 'number' && Number.isFinite(row[field]) ? row[field] as number : null })).sort((a, b) => a.time - b.time)
  const before = extract(source, sourceField), after = extract(result, outputField)
  const plotted = comparable ? [...before, ...after] : after
  const dates = plotted.map((point) => point.time)
  const values = plotted.flatMap((point) => point.value == null ? [] : [point.value])
  if (!dates.length || !values.length) return null
  const minTime = dates.reduce((min, value) => Math.min(min, value), Infinity), maxTime = dates.reduce((max, value) => Math.max(max, value), -Infinity), minValue = values.reduce((min, value) => Math.min(min, value), Infinity), maxValue = values.reduce((max, value) => Math.max(max, value), -Infinity)
  const x = (time: number) => 24 + (time - minTime) / (maxTime - minTime || 1) * 392
  const y = (value: number) => 126 - (value - minValue) / (maxValue - minValue || 1) * 106
  const path = (points: typeof before) => { let connected = false; return points.map((point) => { if (point.value == null) { connected = false; return '' }; const command = connected ? 'L' : 'M'; connected = true; return `${command}${x(point.time)},${y(point.value)}` }).join(' ') }

  return <figure className="transform-chart"><figcaption><strong>{sourceField}</strong> · {groups.length && first ? `${groups.map((field) => `${field}: ${format(first[field])}`).join(' · ')} · ` : ''}{comparable ? 'Исходный и рассчитанный ряд' : 'Рассчитанный ряд'}<span>{comparable && <i className="before"/>}{comparable && 'Было · '}<i/>Станет</span></figcaption><svg viewBox="0 0 440 160" role="img" aria-label="Динамика выбранного ряда после преобразования"><path d="M24 126H416" fill="none" stroke="currentColor" opacity=".2"/>{comparable && <path d={path(before)} fill="none" stroke="#777580" strokeDasharray="4 4" strokeWidth="1.5"/>}<path d={path(after)} fill="none" stroke="#202027" strokeWidth="2"/>{after.length <= 60 && after.filter((point) => point.value != null).map((point, index) => <circle key={index} cx={x(point.time)} cy={y(point.value!)} r="2.5" fill="#202027"><title>{format(new Date(point.time))}: {format(point.value)}</title></circle>)}<text x="24" y="151">{format(new Date(minTime))}</text><text x="416" y="151" textAnchor="end">{format(new Date(maxTime))}</text><text x="24" y="12">{format(maxValue)}</text></svg></figure>
}
