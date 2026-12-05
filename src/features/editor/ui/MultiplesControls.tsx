import { useEffect, useId, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { AnimatePresence, motion, Reorder, useDragControls, useIsPresent, useReducedMotion } from 'framer-motion'
import { ArrowDown, ArrowUp, Copy, Paintbrush, Plus, Trash2, X } from 'lucide-react'
import type { ChartConfig, ChartTextStyle, DataTable } from '../../../core/types'
import { NumberInput, OptionalNumberInput } from '../../../components/NumberInput'
import { usesHorizontalAxes } from '../../../core/chartKinds'
import { ColorScaleSizeFields, HeatmapMissingFields, HeatmapScaleFields } from '../../../components/HeatmapSettings'
import { LegendAppearanceFields } from '../../../components/LegendAppearanceFields'
import { LegendSeriesRow } from '../../../components/LegendSeriesRow'
import { SettingLabel } from '../../../components/SettingHelp'
import { SettingsCheckbox } from '../../../components/SettingsCheckbox'
import { TextStyleEditor } from '../../../components/TextStyleEditor'
import { getChartPlugin } from '../../../core/chartRegistry'
import { compatibleTrackHeadings, MAX_MANUAL_MULTIPLES_SIDE, resizeMultiples, sharedHeatmapReference, sharedLegendItems, type Multiples } from '../model/multiples'
import { canCopyMarkAppearance, copyMultiplesAppearance, panelAppearanceGroups, type PanelAppearanceGroup } from '../model/multiplesAppearance'
import './Multiples.css'

interface Props {
  config: ChartConfig
  table?: DataTable
  scope?: 'setup' | 'graphs' | 'layout' | 'shared'
  selected: number | null
  onChange: Dispatch<SetStateAction<Multiples>>
  onSelect(index: number | null): void
  onAdd(index: number): void
  onLegendTextChange?(style: ChartTextStyle): void
}

function layoutCount(value: number, forms: [string, string, string]) {
  const units = value % 10
  const form = value % 100 >= 11 && value % 100 <= 14 ? 2 : units === 1 ? 0 : units >= 2 && units <= 4 ? 1 : 2
  return `${value} ${forms[form]}`
}

const layoutMatrixSide = 5

function LayoutMatrix({ columns, rows, onChange }: {
  columns: number
  rows: number
  onChange(columns: number, rows: number): void
}) {
  const [preview, setPreview] = useState<{ columns: number; rows: number } | null>(null)
  const { columns: displayedColumns, rows: displayedRows } = preview ?? { columns, rows }
  return <div className="multiples-layout-picker">
    <div className="multiples-layout-matrix" role="group" aria-label="Раскладка графиков" style={{ gridTemplateColumns: `repeat(${layoutMatrixSide}, minmax(0, 1fr))` }} onMouseLeave={() => setPreview(null)}>
      {Array.from({ length: layoutMatrixSide ** 2 }, (_, index) => {
        const column = index % layoutMatrixSide + 1
        const row = Math.floor(index / layoutMatrixSide) + 1
        const selected = column === columns && row === rows
        const lastVisible = column === Math.min(columns, layoutMatrixSide) && row === Math.min(rows, layoutMatrixSide)
        const filled = column <= columns && row <= rows
        const previewed = preview && column <= preview.columns && row <= preview.rows
        return <button type="button" key={index}
          aria-label={`${layoutCount(column, ['колонка', 'колонки', 'колонок'])}, ${layoutCount(row, ['ряд', 'ряда', 'рядов'])}`}
          aria-pressed={selected} tabIndex={lastVisible ? 0 : -1}
          data-filled={filled}
          data-preview={preview ? previewed : undefined}
          onMouseEnter={() => setPreview({ columns: column, rows: row })}
          onClick={() => {
            setPreview(null)
            if (!selected) onChange(column, row)
          }}
          onKeyDown={(event) => {
            const moves: Partial<Record<string, number>> = {
              ArrowLeft: column > 1 ? index - 1 : index,
              ArrowRight: column < layoutMatrixSide ? index + 1 : index,
              ArrowUp: index - layoutMatrixSide,
              ArrowDown: index + layoutMatrixSide,
            }
            const next = moves[event.key]
            if (next === undefined) return
            event.preventDefault()
            setPreview(null)
            const target = event.currentTarget.parentElement?.children[next]
            if (target instanceof HTMLButtonElement) target.focus()
          }}
        />
      })}
    </div>
    <span className="multiples-layout-count" role="status">{displayedColumns} × {displayedRows}</span>
  </div>
}

export function MultiplesControls({ config, table, selected, onChange, onSelect, onAdd, onLegendTextChange, scope = 'setup' }: Props) {
  const grid = config.multiples!
  const maxColumns = Math.max(MAX_MANUAL_MULTIPLES_SIDE, grid.columns)
  const maxRows = Math.max(MAX_MANUAL_MULTIPLES_SIDE, grid.rows)
  const patch = (values: Partial<Multiples>) => onChange((current) => ({ ...current, ...values }))
  const legendItems = useMemo(() => scope === 'layout' && table ? sharedLegendItems(table, grid) : [], [scope, table, grid])
  const scaleReference = scope === 'layout' && grid.sharedLegend && table ? sharedHeatmapReference(table, grid)?.config : undefined
  const hasCommonLegend = Boolean(scaleReference) || legendItems.length > 0
  const scaleAppearance = { ...scaleReference, heatmapScaleMin: null, heatmapScaleMax: null, ...grid.sharedHeatmapAppearance }
  const hasHeatmaps = grid.panels.some((panel) => panel?.config.kind === 'heatmap' || panel?.config.kind === 'calendar-heatmap')
  const patchScale = (values: NonNullable<Multiples['sharedHeatmapAppearance']>) => onChange((current) => ({
    ...current, sharedHeatmapAppearance: { ...current.sharedHeatmapAppearance, ...values },
  }))
  const trackHeadings = compatibleTrackHeadings(grid)
  const hasWaffles = grid.panels.some((panel) => panel?.config.kind === 'waffle')
  const automaticRowHeights = !hasWaffles || grid.panels.some((panel) => panel && usesHorizontalAxes(panel.config))
  const count = grid.panels.filter(Boolean).length
  const source = selected === null ? null : grid.panels[selected]
  const occupied = grid.panels.flatMap((panel, index) => panel ? [{ panel, index }] : [])
  const byId = new Map(occupied.map(({ panel, index }) => [panel.id, { panel, index }]))
  const savedOrder = occupied.map(({ panel }) => panel.id)
  const [previewOrder, setPreviewOrder] = useState<string[] | null>(null)
  const [copySourceId, setCopySourceId] = useState<string | null>(null)
  const [copiedSourceId, setCopiedSourceId] = useState<string | null>(null)
  const copyPanelId = useId()
  const copyTrigger = useRef<HTMLButtonElement>(null)
  const drag = useRef<{ id: string; order: string[]; panels: Multiples['panels'] } | null>(null)
  const order = drag.current?.panels === grid.panels && previewOrder ? previewOrder : savedOrder

  useEffect(() => {
    if (copiedSourceId === null) return
    const timer = window.setTimeout(() => setCopiedSourceId(null), 3000)
    return () => window.clearTimeout(timer)
  }, [copiedSourceId])

  const closeCopy = () => {
    copyTrigger.current?.focus()
    setCopySourceId(null)
  }

  const resize = (columns: number, rows: number) => {
    const next = resizeMultiples(grid, columns, rows)
    onChange(next)
    if (source) {
      const index = next.panels.findIndex((panel) => panel?.id === source.id)
      if (index !== selected) onSelect(index >= 0 ? index : null)
    }
  }

  const finishDrag = (cancelled: boolean) => {
    const current = drag.current
    drag.current = null
    setPreviewOrder(null)
    if (cancelled || !current || current.panels !== grid.panels || current.order.every((id, index) => id === savedOrder[index])) return
    const panels = [...grid.panels]
    current.order.forEach((id, index) => { panels[occupied[index].index] = byId.get(id)!.panel })
    onChange({ ...grid, panels })
    onSelect(occupied[current.order.indexOf(current.id)].index)
  }

  const move = (from: number, to: number) => {
    const panels = [...grid.panels]
    ;[panels[from], panels[to]] = [panels[to], panels[from]]
    onChange({ ...grid, panels }); onSelect(to)
  }
  const duplicate = (index: number) => {
    const target = grid.panels.findIndex((panel) => !panel)
    const panels = [...grid.panels]
    const destination = target < 0 ? panels.length : target
    panels[destination] = { ...structuredClone(grid.panels[index]!), id: crypto.randomUUID() }
    onChange(resizeMultiples({ ...grid, panels }, grid.columns, grid.rows)); onSelect(destination)
  }
  return <section className={scope === 'graphs' ? 'multiples-controls multiples-graph-controls' : 'multiples-controls'}>
    {scope === 'setup' && <button className={`multiples-overview ${selected === null ? 'active' : ''}`} onClick={() => onSelect(null)} aria-pressed={selected === null}>Вся композиция</button>}
    {(scope === 'setup' || scope === 'layout') && <section className="settings-group multiples-layout" aria-label="Расположение графиков">
      {scope === 'setup' && <header><h3>Расположение графиков</h3></header>}<div>
      <LayoutMatrix columns={grid.columns} rows={grid.rows} onChange={resize}/>
      <div className="multiples-dimensions"><label>Колонки<NumberInput min={1} max={maxColumns} value={grid.columns} onValueChange={(columns) => resize(columns, grid.rows)}/></label><label>Ряды<NumberInput min={1} max={maxRows} value={grid.rows} onValueChange={(rows) => resize(grid.columns, rows)}/></label>{scope === 'layout' && <label><SettingLabel clip="multiples-gap" text="Меняет расстояние между ячейками. Поля внутри каждого графика задаются отдельно.">Интервал, px</SettingLabel><NumberInput aria-label="Интервал, px" min={0} max={80} value={grid.gap} onValueChange={(gap) => patch({ gap: Math.max(0, Math.min(80, gap)) })}/></label>}</div>
      {scope === 'layout' && <><h3 className="multiples-alignment-heading">Выравнивание и отступы</h3><SettingsCheckbox ariaLabel="Поля внутри отдельных графиков" isSelected={grid.usePanelMargins ?? false} onChange={(usePanelMargins) => patch({ usePanelMargins })}><SettingLabel clip="multiples-margins" text="Учитывает поля каждого графика внутри его ячейки. Интервал между ячейками задаётся отдельно.">Поля внутри отдельных графиков</SettingLabel></SettingsCheckbox>
      <div className="settings-field-stack">
        <SettingsCheckbox ariaLabel="Выровнять области построения" isSelected={grid.alignPlots ?? false} onChange={(alignPlots) => patch({ alignPlots })}><SettingLabel clip="multiples-align" text="Совмещает границы областей данных в одном ряду или колонке, даже если заголовки и подписи занимают разное место.">Выровнять области построения</SettingLabel></SettingsCheckbox>
        {grid.alignPlots && <small>Границы областей построения совпадают внутри каждого ряда и колонки.</small>}
      </div>
      <div className="settings-field-stack">
        <SettingsCheckbox ariaLabel="Сопоставимые элементы графиков" isSelected={grid.equalCategorySpacing ?? false} onChange={(equalCategorySpacing) => patch({ equalCategorySpacing, ...(equalCategorySpacing && automaticRowHeights ? { rowWeights: undefined } : {}) })}>
          <SettingLabel clip={hasWaffles ? "multiples-waffles" : "multiples-spacing"} text="Уравнивает толщину горизонтальных полос и интервалы между ними. У вафельных диаграмм уравнивает размер квадратов и промежутки.">Сопоставимые элементы графиков</SettingLabel>
        </SettingsCheckbox>
        {grid.equalCategorySpacing && <small>У горизонтальных графиков высота ряда зависит от числа категорий. У вафель размер квадратов общий, а верхний край выравнивается в каждом ряду.</small>}
      </div></>}
      {scope === 'layout' && <div className="multiples-proportions"><h4><SettingLabel clip="multiples-proportions" text="Перетаскивайте разделитель, чтобы дать больше места соседней колонке или ряду. Общий размер холста сохраняется.">Пропорции колонок и рядов</SettingLabel></h4>{(grid.columnWeights || grid.rowWeights) && <button type="button" className="reset-element" onClick={() => patch({ columnWeights: undefined, rowWeights: undefined, ...(automaticRowHeights ? { equalCategorySpacing: false } : {}) })}>Сбросить пропорции</button>}</div>}
    </div></section>}
    {scope === 'layout' && grid.trackHeadings && <details className="settings-group multiples-layout">
      <summary>Заголовки рядов и колонок</summary>
      <div>
        {trackHeadings ? <>
          <SettingsCheckbox ariaLabel="Показывать заголовки рядов и колонок" isSelected={!trackHeadings.hidden}
            onChange={(visible) => patch({ trackHeadings: { ...trackHeadings, hidden: !visible } })}>
            Показывать заголовки рядов и колонок
          </SettingsCheckbox>
          {!trackHeadings.hidden && <div className="multiples-track-headings-fields">
            {(['rows', 'columns'] as const).map((axis) => <fieldset key={axis}>
              <legend>{axis === 'rows' ? 'Ряды' : 'Колонки'}</legend>
              {trackHeadings[axis].map((label, index) => <label key={index}>
                {axis === 'rows' ? 'Ряд' : 'Колонка'} {index + 1}
                <input className="text-input" value={label} onChange={(event) => patch({
                  trackHeadings: { ...trackHeadings, [axis]: trackHeadings[axis].map((heading, i) => i === index ? event.target.value : heading) },
                })}/>
              </label>)}
            </fieldset>)}
          </div>}
        </> : <small>Заголовки доступны при исходном расположении панелей матрицы.</small>}
      </div>
    </details>}
    {scope === 'layout' && <details className="settings-group multiples-layout">
      <summary>Легенда композиции</summary>
      <div>
        <SettingsCheckbox ariaLabel="Общая легенда" isSelected={grid.sharedLegend ?? false} onChange={(sharedLegend) => patch({ sharedLegend })}><SettingLabel clip="multiples-legend" text="Собирает подписи рядов и категорий в одну легенду. Теплокарты с одинаковыми единицами используют общую цветовую шкалу.">Общая легенда</SettingLabel></SettingsCheckbox>
        {grid.sharedLegend && <>
          {hasCommonLegend && <LegendAppearanceFields showMarkers={legendItems.length > 0} value={{ legendPosition: grid.sharedLegendPosition, legendMarker: grid.sharedLegendMarker, legendLabelColorByCategory: grid.sharedLegendColorByCategory }} onChange={(values) => patch({
            sharedLegendPosition: values.legendPosition ?? grid.sharedLegendPosition,
            sharedLegendMarker: values.legendMarker ?? grid.sharedLegendMarker,
            sharedLegendColorByCategory: values.legendLabelColorByCategory ?? grid.sharedLegendColorByCategory,
          })}/>}
          {hasCommonLegend && onLegendTextChange && <TextStyleEditor label="Текст общей легенды" value={config.legendText} customFonts={config.customFonts} onChange={onLegendTextChange}/>}
          {legendItems.length > 0 && <div className="series-label-list"><span>Элементы легенды</span>{legendItems.map((item) => {
            const override = grid.sharedLegendItemOverrides?.[item.id]
            const update = (values: NonNullable<Multiples['sharedLegendItemOverrides']>[string]) => onChange((current) => ({
              ...current,
              sharedLegendItemOverrides: { ...current.sharedLegendItemOverrides, [item.id]: { ...current.sharedLegendItemOverrides?.[item.id], ...values } },
            }))
            return <LegendSeriesRow key={item.id} name={item.label} label={override?.label?.trim() || item.label} color={item.color}
              visible={override?.visible !== false} onVisibleChange={(visible) => update({ visible })}>
              <label>Подпись<input className="text-input" value={override?.label ?? ''} placeholder={item.label} onChange={(event) => update({ label: event.target.value })}/></label>
            </LegendSeriesRow>
          })}</div>}
          {scaleReference && <>
            <small>Шкала задаёт цвета всех теплокарт. Автоматические границы учитывают данные всех панелей.</small>
            <ColorScaleSizeFields config={scaleAppearance} patch={patchScale}/>
            <HeatmapScaleFields config={scaleAppearance} patch={patchScale}/>
            <HeatmapMissingFields config={scaleAppearance} patch={patchScale}/>
          </>}
          {hasHeatmaps && !scaleReference && <small>Для общей цветовой шкалы укажите одинаковые единицы и преобразования значений в настройках теплокарт.</small>}
        </>}
      </div>
    </details>}
    {scope === 'shared' && <section className="settings-group multiples-layout multiples-shared" aria-label="Настройки общих шкал">
      <div>
        <div className="settings-field-stack">
          <SettingsCheckbox ariaLabel="Общая шкала значений" isSelected={grid.sharedValueScale ?? false} onChange={(sharedValueScale) => patch({ sharedValueScale })}><SettingLabel clip="multiples-value-scale" text="Применяет общий диапазон к графикам с совместимыми шкалами. Одинаковая высота или длина теперь означает одинаковое значение.">Общая шкала значений</SettingLabel></SettingsCheckbox>
          {grid.sharedValueScale && <div className="multiples-value-range">
            <div className="multiples-dimensions">
              <label>Минимум<OptionalNumberInput value={grid.valueMin} onValueChange={(valueMin) => patch({ valueMin })}/></label>
              <label>Максимум<OptionalNumberInput value={grid.valueMax} onValueChange={(valueMax) => patch({ valueMax })}/></label>
              <label>Шаг<OptionalNumberInput min={0} value={grid.valueStep} onValueChange={(valueStep) => patch({ valueStep: valueStep != null && valueStep > 0 ? valueStep : null })}/></label>
            </div>
            <small>Авто — по данным совместимых графиков</small>
          </div>}
        </div>
        <SettingsCheckbox ariaLabel="Общий период / диапазон X" isSelected={grid.sharedXScale ?? false} onChange={(sharedXScale) => patch({ sharedXScale })}><SettingLabel clip="multiples-x-scale" text="Задаёт общий период или диапазон X. При наведении совместимые графики отмечают ту же позицию по X. В сетке из данных пропущенные категории оставляют пустые места.">Общий период / диапазон X</SettingLabel></SettingsCheckbox>
        <SettingsCheckbox ariaLabel="Общие подписи категорий" isSelected={grid.sharedCategoryLabels ?? false} onChange={(sharedCategoryLabels) => patch({ sharedCategoryLabels })}><SettingLabel clip="multiples-category-labels" text="У горизонтальных графиков с одним полем категорий оставляет общие подписи слева. Порядок задаёт первый график в ряду.">Общие подписи категорий</SettingLabel></SettingsCheckbox>
        {(grid.sharedValueScale || grid.sharedXScale) && <label className="multiples-scale-labels">
          <SettingLabel clip="multiples-scale-labels" text="Оставляет подписи у каждого графика или убирает повторы внутри сетки. Диапазоны и линии сетки сохраняются.">Подписи общих шкал</SettingLabel>
          <select aria-label="Подписи общих шкал" value={grid.sharedScaleLabels ?? 'all'} onChange={(event) => patch({ sharedScaleLabels: event.target.value as Multiples['sharedScaleLabels'] })}>
            <option value="all">У каждого графика</option>
            <option value="left">Вертикальные — только слева</option>
            <option value="bottom">Горизонтальные — только снизу</option>
            <option value="outer">Только слева и снизу</option>
          </select>
        </label>}
      </div>
    </section>}
    {(scope === 'setup' || scope === 'graphs') && <div className="multiples-manage"><Reorder.Group as="div" axis="y" values={order} className="multiples-panel-list" aria-label="Графики композиции" onReorder={(ids) => {
      if (!drag.current) return
      drag.current.order = ids
      setPreviewOrder(ids)
    }}>{order.map((id, position) => {
      const row = byId.get(id)
      if (!row) return null
      const { panel, index } = row
      const positionNumber = occupied[position].index + 1
      const title = panel.config.title || `График ${index + 1}`
      const canCopy = scope === 'graphs' && table && count > 1
      const copying = canCopy && copySourceId === id
      const disclosureId = `${copyPanelId}-${id}`
      return <MultiplesPanelRow key={id} id={id} selected={selected === index} canDrag={count > 1} hasDisclosure={Boolean(canCopy)}
        name={<><span>{positionNumber}</span><span><strong>{title}</strong><small>{getChartPlugin(panel.config.kind).label}</small></span></>}
        onSelect={() => onSelect(index)} onDragStart={() => { drag.current = { id, order, panels: grid.panels } }} onDragEnd={finishDrag}>
      <div className="multiples-panel-actions">
        {canCopy && <button type="button" ref={copying ? copyTrigger : undefined} aria-label={`Копировать оформление: ${title}`} title="Копировать оформление" aria-expanded={copying} aria-controls={copying ? disclosureId : undefined} onClick={() => {
          setCopiedSourceId(null)
          setCopySourceId(copying ? null : id)
        }}><Paintbrush size={16} aria-hidden="true"/></button>}
        <button aria-label={`Переместить график ${index + 1} назад`} disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={14}/></button><button aria-label={`Переместить график ${index + 1} вперёд`} disabled={index === grid.panels.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={14}/></button><button aria-label={`Дублировать график ${index + 1}`} onClick={() => duplicate(index)}><Copy size={14}/></button><button aria-label={`Удалить график ${index + 1}`} onClick={() => { onChange({ ...grid, panels: grid.panels.map((item, position) => position === index ? null : item) }); if (selected === index) onSelect(null) }}><Trash2 size={14}/></button>
      </div>
      {canCopy && <small className="multiples-copy-status" role="status">{copiedSourceId === id ? 'Оформление применено' : ''}</small>}
      <AnimatePresence>{copying && <CopyPanelAppearance id={disclosureId} grid={grid} sourceId={id} onClose={closeCopy} onApply={(targetIds, groups) => {
        onChange((current) => copyMultiplesAppearance(table, current, id, targetIds, groups))
        closeCopy()
        setCopiedSourceId(id)
      }}/>}</AnimatePresence>
    </MultiplesPanelRow>})}</Reorder.Group>
    <button className="multiples-add button" onClick={() => onAdd(grid.panels.findIndex((panel) => !panel) < 0 ? grid.panels.length : grid.panels.findIndex((panel) => !panel))}><Plus size={15}/>Добавить график</button></div>}
  </section>
}

function MultiplesPanelRow({ id, selected, canDrag, hasDisclosure, name, onSelect, onDragStart, onDragEnd, children }: {
  id: string
  selected: boolean
  canDrag: boolean
  hasDisclosure: boolean
  name: ReactNode
  onSelect(): void
  onDragStart(): void
  onDragEnd(cancelled: boolean): void
  children: ReactNode
}) {
  const controls = useDragControls()
  const moved = useRef(false)
  const reduceMotion = useReducedMotion()
  return <Reorder.Item as="div" value={id} className={selected ? 'selected' : ''} dragListener={false} dragControls={controls}
    layout={hasDisclosure ? 'position' : true} dragMomentum={false} dragElastic={0}
    transition={{ layout: { duration: hasDisclosure || reduceMotion ? 0 : .15, ease: 'easeOut' } }}
    whileDrag={{ zIndex: 2, boxShadow: '0 0 0 1px var(--line)' }}
    onDragStart={() => { moved.current = true; onDragStart() }}
    onDragEnd={(event) => {
      window.setTimeout(() => { moved.current = false }, 0)
      onDragEnd(event.type === 'pointercancel')
    }}>
    <button type="button" className="multiples-panel-name" aria-pressed={selected} onPointerDown={(event) => {
      moved.current = false
      if (canDrag && event.button === 0) controls.start(event)
    }} onClick={() => { if (!moved.current) onSelect() }}>{name}</button>
    {children}
  </Reorder.Item>
}

const appearanceGroupIds = Object.keys(panelAppearanceGroups) as PanelAppearanceGroup[]

function CopyPanelAppearance({ id, grid, sourceId, onApply, onClose }: { id: string; grid: Multiples; sourceId: string; onApply(targetIds: string[], groups: PanelAppearanceGroup[]): void; onClose(): void }) {
  const isPresent = useIsPresent()
  const reduceMotion = useReducedMotion()
  const headingId = useId()
  const groupsLabelId = useId()
  const targetsLabelId = useId()
  const [groups, setGroups] = useState(appearanceGroupIds)
  const [selected, setSelected] = useState<string[]>([])
  const targets = grid.panels.flatMap((panel, index) => panel && panel.id !== sourceId ? [{ panel, index }] : [])
  const source = grid.panels.find((panel) => panel?.id === sourceId)
  const markTargets = new Set(targets.filter(({ panel }) => source && canCopyMarkAppearance(source.config, panel.config)).map(({ panel }) => panel.id))
  const availableGroups = appearanceGroupIds.filter((group) => group !== 'marks' || markTargets.size > 0)
  const allGroupsSelected = availableGroups.every((group) => groups.includes(group))
  const hasCommonGroup = groups.some((group) => group !== 'marks')
  const compatibleIds = new Set(targets.flatMap(({ panel }) => hasCommonGroup || groups.includes('marks') && markTargets.has(panel.id) ? [panel.id] : []))
  const targetIds = selected.filter((id) => compatibleIds.has(id))
  const allSelected = compatibleIds.size > 0 && targetIds.length === compatibleIds.size
  return <motion.div className="multiples-copy-disclosure" inert={!isPresent} aria-hidden={!isPresent}
    initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
    transition={{ duration: reduceMotion ? 0 : .18, ease: [.2, .65, .3, 1] }}>
  <section id={id} aria-labelledby={headingId} className="settings-group multiples-copy-appearance" onKeyDown={(event) => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    onClose()
  }}>
    <header><h4 id={headingId}>Копировать оформление</h4><button type="button" aria-label="Закрыть настройки копирования" onClick={onClose}><X size={16} aria-hidden="true"/></button></header>
    <div>
      <fieldset aria-labelledby={groupsLabelId}>
        <legend><span className="multiples-copy-group-heading">
          <span id={groupsLabelId}>Что перенести</span>
          <button className="multiples-copy-select-all" type="button" onClick={() => setGroups(allGroupsSelected ? [] : availableGroups)}>{allGroupsSelected ? 'Снять все' : 'Выбрать все'}</button>
        </span></legend>
        {availableGroups.map((group) => <SettingsCheckbox key={group} isSelected={groups.includes(group)} onChange={(checked) => {
          setGroups((current) => checked ? [...current, group] : current.filter((item) => item !== group))
        }}>{panelAppearanceGroups[group].label}</SettingsCheckbox>)}
      </fieldset>
      <fieldset aria-labelledby={targetsLabelId}>
        <legend><span className="multiples-copy-group-heading">
          <span id={targetsLabelId}>Куда применить</span>
          <button className="multiples-copy-select-all" type="button" disabled={!compatibleIds.size} onClick={() => setSelected(allSelected ? [] : [...compatibleIds])}>{allSelected ? 'Снять выбор' : 'Выбрать все'}</button>
        </span></legend>
        {targets.map(({ panel, index }) => <SettingsCheckbox key={panel.id} isDisabled={!compatibleIds.has(panel.id)} isSelected={targetIds.includes(panel.id)} onChange={(checked) => {
          setSelected((current) => checked ? [...current, panel.id] : current.filter((id) => id !== panel.id))
        }}>{index + 1}. {panel.config.title || 'График'}</SettingsCheckbox>)}
      </fieldset>
      <button className="button" type="button" disabled={!targetIds.length} onClick={() => onApply(targetIds, groups)}>Применить оформление</button>
    </div>
  </section>
  </motion.div>
}
