import { CircleHelp, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { SettingsCheckbox } from '../../../components/SettingsCheckbox'
import { getChartPlugin } from '../../../core/chartRegistry'
import type { ChartConfig, ColumnType, DataTable } from '../../../core/types'
import { gridChartKinds, planGridFromData, type GridChartKind, type GridMode, type GridPlan, type GridRequest } from '../model/multiplesFromData'
import { MAX_MULTIPLES_COLUMNS } from '../model/multiples'
import { MultiplesModeExample } from './MultiplesModeExample'
import './MultiplesFromData.css'

const modes: Array<{ id: GridMode; label: string; description: string }> = [
  { id: 'measures', label: 'По показателям', description: 'График на каждый выбранный показатель' },
  { id: 'groups', label: 'По группам', description: 'График на каждую группу строк' },
  { id: 'matrix', label: 'Матрица', description: 'График на пересечении ряда и колонки' },
]

export function MultiplesFromDataDialog({ table, types, config, onCreate, onClose }: {
  table: DataTable
  types: Record<string, ColumnType>
  config: ChartConfig
  onCreate(request: GridRequest, plan: GridPlan): void
  onClose(): void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const exampleTrigger = useRef<HTMLButtonElement>(null)
  const [mode, setMode] = useState<GridMode>('measures')
  const [example, setExample] = useState<GridMode | null>(null)
  const [chosenKind, setKind] = useState(config.kind)
  const [chosenX, setX] = useState(config.xField)
  const [chosenRow, setRow] = useState('')
  const [chosenColumn, setColumn] = useState('')
  const [chosenColumns, setColumns] = useState<number | undefined>()
  const [indicators, setIndicators] = useState<string[]>()
  const [selected, setSelected] = useState(config.yFields)
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const [error, setError] = useState('')
  const replacing = Boolean(config.multiples?.panels.some(Boolean))

  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => {
    if (!example) exampleTrigger.current?.focus()
  }, [example])

  const kinds = gridChartKinds.filter((kind) => mode !== 'measures' || !['butterfly', 'normalized-stacked-bar', 'normalized-stacked-area', 'stacked-bar', 'stacked-area'].includes(kind))
  const defaultKind = table.columns.some((field) => types[field] === 'date') ? 'line' : 'bar'
  const kind = kinds.find((candidate) => candidate === chosenKind) ?? defaultKind
  const calendar = kind === 'calendar-heatmap'
  const dimensions = [...table.columns.filter((field) => types[field] !== 'number'), ...table.columns.filter((field) => types[field] === 'number')]
  const rowField = dimensions.includes(chosenRow) ? chosenRow : dimensions.find((field) => field !== chosenX && (!calendar || types[field] !== 'date')) ?? dimensions[0] ?? ''
  const columnOptions = dimensions.filter((field) => field !== rowField)
  const columnField = columnOptions.includes(chosenColumn) ? chosenColumn : columnOptions.find((field) => field !== chosenX && (!calendar || types[field] !== 'date')) ?? columnOptions[0] ?? ''
  const splitFields = mode === 'matrix' ? [rowField, columnField] : mode === 'groups' ? [rowField] : []
  const axisOptions = table.columns.filter((field) => !splitFields.includes(field))
  const xField = axisOptions.includes(chosenX) && (!calendar || types[chosenX] === 'date') ? chosenX : axisOptions.find((field) => types[field] === 'date') ?? axisOptions[0] ?? ''
  const numeric = axisOptions.filter((field) => types[field] === 'number' && (kind === 'histogram' || field !== xField))
  const availableSelected = selected.filter((field) => numeric.includes(field))
  const single = kind === 'histogram' || kind === 'waffle' || calendar
  const leftField = numeric.includes(left) ? left : availableSelected[0] ?? numeric[0] ?? ''
  const rightOptions = numeric.filter((field) => field !== leftField)
  const rightField = rightOptions.includes(right) ? right : rightOptions[0] ?? ''
  const needsSeveral = kind === 'normalized-stacked-area' || kind === 'normalized-stacked-bar'
  const measures = mode === 'measures' ? (indicators ?? numeric).filter((field) => numeric.includes(field))
    : kind === 'butterfly' ? [leftField, rightField]
    : single ? availableSelected.slice(0, 1).concat(availableSelected.length ? [] : numeric.slice(0, 1))
    : availableSelected.length || !selected.length ? availableSelected : numeric.slice(0, needsSeveral ? 2 : 1)
  const request: GridRequest = { mode, kind, xField, rowField, columnField, measures, columns: chosenColumns }
  const signature = JSON.stringify(request)
  const preview = useMemo(() => {
    try { return { plan: planGridFromData(table, JSON.parse(signature)), error: '' } }
    catch (cause) { return { plan: null, error: cause instanceof Error ? cause.message : 'Проверьте поля сетки.' } }
  }, [table, signature])
  const titles = preview.plan?.panels.flatMap((panel) => panel ? [panel.title] : []) ?? []

  const field = (label: string, value: string, options: string[], onChange: (field: string) => void) =>
    <label>{label}<select value={value} onChange={(event) => onChange(event.target.value)}>
      {!options.length && <option value="">Нет подходящих столбцов</option>}
      {options.map((column) => <option key={column}>{column}</option>)}
    </select></label>
  const chooseKind = (kind: GridChartKind) => {
    setKind(kind)
    if (kind === 'normalized-stacked-area' || kind === 'normalized-stacked-bar') {
      setSelected((current) => [...new Set([...current.filter((field) => numeric.includes(field)), ...numeric])].slice(0, Math.max(2, availableSelected.length)))
    }
  }

  return <dialog className="date-dialog multiples-builder data-settings" ref={dialog} aria-labelledby="multiples-builder-title" onClose={onClose} onCancel={(event) => {
    if (example) { event.preventDefault(); setExample(null) }
  }} onClick={(event) => {
    if (event.target !== event.currentTarget) return
    const bounds = event.currentTarget.getBoundingClientRect()
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose()
  }}>
    <header><div><h2 id="multiples-builder-title">Создать сетку из данных</h2><p>Выберите, какие данные попадут в каждую панель. Исходная таблица сохранится.</p></div><button type="button" aria-label="Закрыть" onClick={onClose}><X size={18}/></button></header>
    {example && <div className="dialog-body multiples-builder-guide">
      <MultiplesModeExample key={example} mode={example} label={modes.find(({ id }) => id === example)!.label} onBack={() => setExample(null)}/>
    </div>}
    <form hidden={example !== null} onChange={() => setError('')} onSubmit={(event) => {
      event.preventDefault()
      if (!preview.plan) return
      try { onCreate(request, preview.plan) }
      catch (cause) { setError(cause instanceof Error ? cause.message : 'Не удалось создать сетку.') }
    }}>
      <div className="dialog-body multiples-builder-body">
        <fieldset className="multiples-builder-modes">
          <legend>Как разделить данные</legend>
          {modes.map(({ id, label, description }) => <div className="multiples-builder-mode" key={id}>
            <label>
              <input autoFocus={mode === id} type="radio" name="grid-mode" value={id} checked={mode === id} onChange={() => { setMode(id); setColumns(undefined); setExample(null) }}/>
              <span><strong>{label}</strong><small>{description}</small></span>
            </label>
            <button type="button" className="multiples-mode-help" aria-label={`Показать пример · ${label}`}
              onClick={(event) => { exampleTrigger.current = event.currentTarget; setExample(id) }}><CircleHelp size={17} aria-hidden="true"/></button>
          </div>)}
        </fieldset>
        <div className="multiples-builder-fields">
          <label>Тип графиков<select value={kind} onChange={(event) => chooseKind(event.target.value as GridChartKind)}>
            {kinds.map((id) => <option key={id} value={id}>{getChartPlugin(id).label}</option>)}
          </select></label>
          {kind !== 'histogram' && field(calendar ? 'Дата' : kind === 'horizontal-bar' || kind === 'butterfly' || kind === 'waffle' ? 'Категории' : 'Ось X', xField, axisOptions, setX)}
          {mode === 'groups' && field('Столбец групп', rowField, dimensions, setRow)}
          {mode === 'matrix' && <>{field('Ряды матрицы', rowField, dimensions, setRow)}{field('Колонки матрицы', columnField, columnOptions, setColumn)}</>}
          {kind === 'butterfly' && <>{field('Показатель слева', leftField, numeric, setLeft)}{field('Показатель справа', rightField, rightOptions, setRight)}</>}
          {mode !== 'measures' && single && field('Показатель', measures[0] ?? '', numeric, (value) => setSelected([value]))}
        </div>
        {(mode === 'measures' || !single && kind !== 'butterfly') && <fieldset className="multiples-builder-measures">
          <legend>Показатели</legend>
          <small className="multiples-measure-hint">{mode === 'measures' ? 'По одному графику на каждый отмеченный столбец.' : 'Эти показатели будут на всех графиках.'}</small>
          {!numeric.length && <p>В выбранных полях нет числовых показателей.</p>}
          {numeric.map((name) => <SettingsCheckbox key={name} isSelected={measures.includes(name)} onChange={(checked) => {
            const next = checked ? [...measures, name] : measures.filter((field) => field !== name)
            if (mode === 'measures') setIndicators(next)
            else setSelected(next)
          }}>{name}</SettingsCheckbox>)}
        </fieldset>}
        <div className="multiples-builder-summary">
          {mode !== 'matrix' && <label>Колонки сетки<select value={chosenColumns ?? ''} onChange={(event) => setColumns(Number(event.target.value) || undefined)}>
            <option value="">Автоматически</option>
            {Array.from({ length: MAX_MULTIPLES_COLUMNS }, (_, index) => index + 1).map((value) => <option key={value}>{value}</option>)}
          </select></label>}
          <div role="status">{preview.plan ? <>
            <strong>{preview.plan.columns} × {preview.plan.rows} · графиков {titles.length}</strong>
            <small>{titles.slice(0, 4).join(' / ')}{titles.length > 4 ? ' / …' : ''}</small>
            {preview.plan.panels.length > titles.length && mode === 'matrix' && <small>Комбинации без данных оставят пустые ячейки.</small>}
          </> : <p>{preview.error}</p>}</div>
        </div>
        {error && <p role="alert" className="multiples-builder-error">{error}</p>}
        {replacing && <p className="multiples-builder-replace">Новая сетка заменит текущую. Замену можно отменить.</p>}
      </div>
      <footer><button type="button" className="button" onClick={onClose}>Отмена</button><button type="submit" className="button primary" disabled={!preview.plan}>{replacing ? 'Заменить сетку' : 'Создать сетку'}</button></footer>
    </form>
  </dialog>
}
