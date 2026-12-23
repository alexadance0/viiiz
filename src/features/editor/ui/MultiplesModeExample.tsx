import { gridDefaults } from '../../../core/chartKinds'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { ChartCanvasHandle } from '../../../components/ChartCanvas'
import { legacyBarElementKey } from '../../chart-types/bar/compiler'
import { chartTableForConfig } from '../../../core/chartData'
import { getChartPlugin } from '../../../core/chartRegistry'
import type { DataTable, DataValue } from '../../../core/types'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { resolveMultiplesPanels } from '../model/multiples'
import { createGridFromData, planGridFromData, type GridMode, type GridRequest } from '../model/multiplesFromData'
import { revealExampleMarks } from './multiplesExampleMotion'
import populationData from '../model/data/gridPopulation.json'

const ChartCanvas = lazy(() => import('../../../components/ChartCanvas').then(({ ChartCanvas }) => ({ default: ChartCanvas })))
const steps = ['Таблица', 'Тип графика', 'Поля', 'Разбиение', 'Результат']
const width = 300
const height = 176
const matrixStyles = { Мужчины: { color: '#4259aa' }, Женщины: { color: '#a14c73' } }

function sample(name: string, columns: string[], rows: DataValue[][]): DataTable {
  return { name, columns, rows: rows.map((row) => Object.fromEntries(columns.map((column, i) => [column, row[i]]))) }
}

const population = populationData as Array<[string, number, Array<[string, number, number]>]>
const populationRows = population
  .filter(([country, year]) => country !== 'США' && year !== 2100)
  .flatMap(([country, year, groups]) => [groups[0], groups[5], groups[12]].map(([age, male, female]) => [country, year, age, male, female]))

const examples: Record<GridMode, {
  table: DataTable
  request: GridRequest
  title: string
  source: string
  suitable: string
  shape: string
  chartReason: string
  alternatives: string
  mappingNote: string
  split: string
  result: string
  unit?: string
}> = {
  measures: {
    table: sample('Ожидания G7 на 2025 год', ['Страна', 'Цены обгонят доходы', 'Инфляция вырастет'], [['Франция', 82, 69], ['Япония', 56, 74]]),
    request: { mode: 'measures', kind: 'bar', xField: 'Страна', measures: ['Цены обгонят доходы', 'Инфляция вырастет'], rowField: '', columnField: '', columns: 2 },
    title: 'Два экономических ожидания',
    source: 'Ipsos, Predictions 2025, стр. 24',
    suitable: 'Выбирайте этот режим, когда разные показатели уже записаны в отдельных числовых столбцах. Каждая строка описывает одну страну, дату или другую общую категорию.',
    shape: 'Здесь одна строка — одна страна. Два соседних столбца содержат доли ответивших «вероятно» на разные вопросы. Одинаковые единицы позволяют использовать одну шкалу.',
    chartReason: 'Столбцы хорошо сравнивают отдельные категории. Здесь удобнее сопоставить высоту двух столбцов для Франции и Японии.',
    alternatives: 'Для показателей по датам подойдёт линия. Для длинных названий категорий удобна линейчатая диаграмма.',
    mappingNote: 'Отметьте оба числовых столбца. Поле «Страна» станет осью X на каждом графике.',
    split: 'Редактор берёт все строки. Для каждой панели он оставляет один выбранный показатель и общую колонку «Страна».',
    result: 'У панелей одинаковая шкала от 0 до 100%. Во Франции чаще ожидали опережающего роста цен, в Японии — роста инфляции.',
    unit: '%',
  },
  groups: {
    table: sample('Соцсети подростков США', ['Платформа', 'Период', 'Пользуются'], [
      ['Facebook', '2014–15', 71], ['Facebook', '2022', 32], ['Facebook', '2024', 32],
      ['Instagram', '2014–15', 52], ['Instagram', '2022', 62], ['Instagram', '2024', 61],
    ]),
    request: { mode: 'groups', kind: 'line', rowField: 'Платформа', columnField: '', xField: 'Период', measures: ['Пользуются'], columns: 2 },
    title: 'Как изменился охват соцсетей',
    source: 'Pew Research Center, опросы подростков США',
    suitable: 'Выбирайте этот режим, если один и тот же показатель записан в одном числовом столбце, а другой столбец указывает группу. Название группы может повторяться в нескольких строках.',
    shape: 'У каждой платформы по три строки. В них указаны раунды опроса и доля подростков, которые пользуются этой платформой.',
    chartReason: 'Линия показывает направление изменений между раундами. В этом примере раунды расположены по порядку с равным шагом.',
    alternatives: 'Если на оси X страны или другие независимые категории, выберите столбцы. Для сравнения распределений по группам подойдёт гистограмма, если каждая строка описывает отдельное наблюдение.',
    mappingNote: 'Платформа делит строки между панелями. Период и доля пользователей остаются внутри каждого графика.',
    split: 'Для каждой платформы редактор отбирает только её строки. Поля оси X и показателя остаются одинаковыми на всех панелях.',
    result: 'Facebook резко снизился между первыми двумя опросами. Instagram вырос и затем почти не изменился. Общая шкала позволяет сравнить величину изменений.',
    unit: '%',
  },
  matrix: {
    table: sample('Возрастные группы Китая и Индии', ['Страна', 'Год', 'Возраст', 'Мужчины', 'Женщины'], populationRows),
    request: { mode: 'matrix', kind: 'butterfly', rowField: 'Страна', columnField: 'Год', xField: 'Возраст', measures: ['Мужчины', 'Женщины'] },
    title: 'Возрастные пирамиды Китая и Индии',
    source: 'ООН, World Population Prospects 2024, средний сценарий',
    suitable: 'Матрица подходит для сравнения сразу по двум признакам. Для каждой пары значений могут быть свои строки с категориями или наблюдениями для графика. Выбирайте поля с небольшим числом значений: мастер поддерживает до шести рядов и семи колонок.',
    shape: 'Страна и год задают ячейку. Внутри каждой пары есть три возрастные группы и два показателя в млн человек.',
    chartReason: 'Двусторонняя диаграмма Butterfly ставит мужчин и женщин по разные стороны одной возрастной шкалы. Так удобно сравнить две величины в каждой категории.',
    alternatives: 'Для одного показателя по категориям подойдут столбцы, а для временного ряда внутри каждой ячейки — линия.',
    mappingNote: 'Страна идёт в ряды, год — в колонки. Возраст, мужчины и женщины используются внутри каждой панели.',
    split: 'Редактор одновременно проверяет страну и год. В ячейку попадают только строки, которые совпали по обоим полям. Если такой пары нет, ячейка остаётся пустой.',
    result: 'Страны расположены по рядам, годы — по колонкам. Мужчины слева, женщины справа. Все панели используют одну шкалу в млн человек.',
  },
}

type TableHighlight = { rows: DataTable['rows']; xField: string; measures: string[] }
type FlyingValue = { key: string; text: string; x: number; y: number }

function ExampleTable({ table, highlight }: { table: DataTable; highlight?: TableHighlight }) {
  const usesField = (field: string) => highlight?.xField === field || highlight?.measures.includes(field)
  const rows = highlight ? table.rows : table.rows.slice(0, 6)
  return <>
    <table aria-label="Данные примера" className={highlight ? 'multiples-highlight-table' : undefined}>
      <thead><tr>{table.columns.map((field) => <th key={field} scope="col" data-used={usesField(field) || undefined}>{field}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => {
        const matches = highlight?.rows.includes(row)
        return <tr key={index} data-matches={matches || undefined}>{table.columns.map((field) => {
          const value = row[field]
          const mark = matches && highlight?.measures.includes(field) ? legacyBarElementKey(field, row[highlight.xField]) : undefined
          return <td key={field} data-used={usesField(field) || undefined} data-example-mark={mark}>
            {typeof value === 'number' && !Number.isInteger(value) ? value.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) : String(value ?? '—')}
          </td>
        })}</tr>
      })}</tbody>
    </table>
    {rows.length < table.rows.length && <small>Показано {rows.length} из {table.rows.length} строк примера.</small>}
  </>
}

function ExampleResult({ example, panelIndex, flight }: { example: typeof examples[GridMode]; panelIndex: number; flight: FlyingValue[] }) {
  const { table, request, unit } = example
  const selectedChart = useRef<ChartCanvasHandle>(null)
  const selectedPanel = useRef<HTMLDivElement>(null)
  const flightLayer = useRef<HTMLDivElement>(null)
  const [flying, setFlying] = useState(flight.length > 0)

  useEffect(() => {
    if (!flight.length) return
    const start = performance.now()
    let frame = 0
    const animations: Animation[] = []
    const animate = () => {
      const targets = selectedChart.current?.getMarkPositions?.()
      if (!targets && performance.now() - start < 1800) {
        frame = requestAnimationFrame(animate)
        return
      }
      const chips = flightLayer.current?.children
      const arrivals = flight.flatMap(({ key, text, x, y }, index) => {
        const chip = chips?.[index]
        const target = targets?.get(key)
        if (!chip || !target) return []
        const delay = index * 145
        const end = `translate(${target.x - x}px, ${target.y - y}px)`
        animations.push(chip.animate([
          { transform: 'translate(0, 0) scale(1)', opacity: 1, easing: 'cubic-bezier(.3,0,.25,1)' },
          { transform: `${end} scale(.9)`, opacity: 1, offset: .75, easing: 'ease-out' },
          { transform: `${end} scale(.45)`, opacity: 0 },
        ], { duration: 560, delay, easing: 'linear', fill: 'forwards' }))
        return [{ ...target, text, at: delay + 420 }]
      })
      const chart = selectedPanel.current
      const kind = request.kind
      if (chart && (kind === 'bar' || kind === 'line' || kind === 'butterfly')) {
        const colors = kind === 'butterfly' ? Object.values(matrixStyles).map(({ color }) => color) : [kind === 'line' ? '#08796f' : '#4156aa']
        animations.push(...revealExampleMarks(chart, kind, arrivals, colors))
      }
      void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
        if (flightLayer.current) setFlying(false)
      })
    }
    frame = requestAnimationFrame(animate)
    return () => {
      cancelAnimationFrame(frame)
      animations.forEach((animation) => animation.cancel())
    }
  }, [flight, request.kind])
  const { grid, panels } = useMemo(() => {
    const base = createDefaultChartConfig()
    const plan = planGridFromData(table, request)
    const palette = [request.kind === 'line' ? '#08796f' : '#4156aa']
    const config = createGridFromData(table, { ...base, palette, numberSuffix: unit ?? '', numberDecimals: 0 }, request, plan)
    const grid = config.multiples!
    if (grid.trackHeadings) grid.trackHeadings.hidden = true
    grid.sharedLegend = false
    grid.sharedScaleLabels = 'all'
    if (unit) { grid.valueMin = 0; grid.valueMax = 100; grid.valueStep = 25 }
    grid.panels = grid.panels.map((panel) => panel && { ...panel, config: {
      ...panel.config, showLegend: false, showValues: request.kind === 'bar', showXTicks: false,
      valueText: { ...panel.config.valueText, color: '#293968' },
      ...gridDefaults({ kind: request.kind }), xAxisLabelRotate: 0,
      headerPlotGap: 9, titleText: { ...panel.config.titleText, size: 20 },
      xAxisLabelText: { ...(panel.config.xAxisLabelText ?? panel.config.axisLabelText), size: 14 },
      yAxisLabelText: { ...(panel.config.yAxisLabelText ?? panel.config.axisLabelText), size: 14 },
      seriesStyles: request.mode === 'matrix' ? matrixStyles : request.kind === 'line' ? {
        [request.measures[0]]: { showMarker: true, markerSize: 7, markerFill: palette[0], markerBorder: '#fff', markerBorderWidth: 1 },
      } : panel.config.seriesStyles,
    } })
    return { grid, panels: resolveMultiplesPanels(table, grid, width, height) }
  }, [table, request, unit])

  return <figure className="multiples-example-result" data-transforming={flying || undefined}>
    <figcaption><strong>{example.title}</strong><span>{example.result}</span></figcaption>
    {request.mode === 'matrix' && <div className="multiples-example-legend" aria-label="Легенда">
      {Object.entries(matrixStyles).map(([name, { color }]) => <span key={name}><i aria-hidden="true" style={{ background: color }}/>{name}</span>)}
    </div>}
    <div className="multiples-example-panels" aria-label="Готовая сетка" style={{ gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))` }}>
      <Suspense fallback={<p role="status">Подготовка графиков…</p>}>
        {panels.map((panel, index) => <div key={grid.panels[index]?.id ?? index} className="multiples-example-chart" ref={panelIndex === index ? selectedPanel : undefined} data-example-selected={panelIndex === index || undefined} style={{ aspectRatio: `${width} / ${height}` }}>
          {panel ? <ChartCanvas ref={panelIndex === index ? selectedChart : undefined} config={panel} table={table} disableViewGestures/> : <span>Нет данных</span>}
        </div>)}
      </Suspense>
    </div>
    <small>Выбранная панель · {grid.panels[panelIndex]?.config.title}</small>
    <small>Источник · {example.source}</small>
    {flying && <div className="multiples-example-flight" ref={flightLayer} aria-hidden="true">
      {flight.map(({ key, text, x, y }) => <span key={key} style={{ left: x, top: y }}><span>{text}</span></span>)}
    </div>}
  </figure>
}

export function MultiplesModeExample({ mode, label, onBack }: { mode: GridMode; label: string; onBack(): void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const splitPage = useRef<HTMLDivElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  const [step, setStep] = useState(0)
  const [panelIndex, setPanelIndex] = useState(0)
  const [flight, setFlight] = useState<FlyingValue[]>([])
  const goToStep = (next: number) => {
    if (next === step) return
    const animate = step === 3 && next === 4 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const cells = animate ? splitPage.current?.querySelectorAll<HTMLElement>('[data-example-mark]') : undefined
    const dialogBounds = splitPage.current?.closest('dialog')?.getBoundingClientRect()
    setFlight(Array.from(cells ?? [], (cell) => {
      const { left, top, width, height } = cell.getBoundingClientRect()
      return { key: cell.dataset.exampleMark!, text: cell.textContent?.trim() ?? '', x: left + width / 2, y: top + height / 2 }
    }).filter(({ y }) => y > Math.max(0, dialogBounds?.top ?? 0) && y < Math.min(window.innerHeight, dialogBounds?.bottom ?? window.innerHeight)))
    setStep(next)
  }
  const example = examples[mode]
  const { request, table } = example
  const plan = useMemo(() => planGridFromData(table, request), [table, request])
  const panel = plan.panels[panelIndex]!
  const selected = chartTableForConfig(table, { facetFilters: panel.filters })
  const chartLabel = getChartPlugin(request.kind).label
  const mappings = [
    ...(mode === 'groups' ? [['Столбец групп', request.rowField]] : []),
    ...(mode === 'matrix' ? [['Ряды матрицы', request.rowField], ['Колонки матрицы', request.columnField]] : []),
    [request.kind === 'butterfly' ? 'Категории' : 'Ось X', request.xField],
    ...(request.kind === 'butterfly' ? [['Показатель слева', request.measures[0]], ['Показатель справа', request.measures[1]]] : [['Показатели', request.measures.join(' · ')]]),
  ]

  return <section className="multiples-mode-example" id="multiples-mode-example" aria-label={`Пример · ${label}`}>
    <header><h3 ref={heading} tabIndex={-1}>{label}</h3><span>Шаг {step + 1} из {steps.length}</span></header>
    <nav aria-label="Этапы примера">{steps.map((name, index) =>
      <button key={name} type="button" aria-current={step === index ? 'step' : undefined} onClick={() => goToStep(index)}>{name}</button>,
    )}</nav>
    <div className="multiples-example-page" ref={splitPage}>
      <h4 aria-live="polite">{['Какая таблица подходит', 'Какой тип графика выбрать', 'Какие поля указать', 'Как распределяются данные', 'Готовая сетка'][step]}</h4>
      {step === 0 && <><p>{example.suitable}</p><ExampleTable table={table}/><small>{example.shape}</small><small>Источник · {example.source}</small></>}
      {step === 1 && <><dl><div><dt>Тип графиков</dt><dd>{chartLabel}</dd></div></dl><p>{example.chartReason}</p><p>{example.alternatives}</p></>}
      {step === 2 && <><dl>{mappings.map(([field, value]) => <div key={field}><dt>{field}</dt><dd>{value}</dd></div>)}</dl><p>{example.mappingNote}</p></>}
      {step === 3 && <><p>{example.split}</p>
        <div className="multiples-example-filter" role="group" aria-label="Данные панели">
          {plan.panels.map((item, index) => item && <button type="button" key={index} aria-pressed={panelIndex === index} onClick={() => setPanelIndex(index)}>{item.title}</button>)}
        </div>
        <div className="multiples-example-table-key">
          <span>Строки панели</span><span>Поля графика</span><span>Значения на графике</span>
        </div>
        <ExampleTable table={table} highlight={{ rows: selected.rows, xField: request.xField, measures: panel.measures }}/>
        <small>В этой панели {selected.rows.length.toLocaleString('ru-RU')} из {table.rows.length.toLocaleString('ru-RU')} строк таблицы.</small>
        <small>Если категория повторяется внутри панели, её значения объединяются по правилу агрегации графика.</small>
      </>}
      {step === 4 && <ExampleResult example={example} panelIndex={panelIndex} flight={flight}/>}
    </div>
    <footer>
      <button type="button" className="multiples-example-back" onClick={onBack}>К настройкам сетки</button>
      <button type="button" className="button" disabled={step === 0} onClick={() => goToStep(step - 1)}><ArrowLeft size={14}/>Назад</button>
      <button type="button" className="button" disabled={step === steps.length - 1} onClick={() => goToStep(step + 1)}>Далее<ArrowRight size={14}/></button>
    </footer>
  </section>
}
