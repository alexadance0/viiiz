import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Reorder, useReducedMotion } from 'framer-motion'
import { ArrowDown, ArrowUp, ChevronDown, Copy, Plus, Trash2 } from 'lucide-react'
import type { ChartConfig, ChartTextStyle, DataTable } from '../../../core/types'
import { NumberInput, OptionalNumberInput } from '../../../components/NumberInput'
import { usesHorizontalAxes } from '../../../core/chartKinds'
import { HeatmapMissingFields, HeatmapScaleFields } from '../../../components/HeatmapSettings'
import { LegendAppearanceFields } from '../../../components/LegendAppearanceFields'
import { SettingLabel } from '../../../components/SettingHelp'
import { SettingsCheckbox } from '../../../components/SettingsCheckbox'
import { TextStyleEditor } from '../../../components/TextStyleEditor'
import { getChartPlugin } from '../../../core/chartRegistry'
import { compatibleTrackHeadings, MAX_MULTIPLES_COLUMNS, resizeMultiples, sharedHeatmapReference, sharedLegendItems, type Multiples } from '../model/multiples'
import { copyMultiplesAppearance, panelAppearanceGroups, type PanelAppearanceGroup } from '../model/multiplesAppearance'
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

export function MultiplesControls({ config, table, selected, onChange, onSelect, onAdd, onLegendTextChange, scope = 'setup' }: Props) {
  const grid = config.multiples!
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
  const drag = useRef<{ id: string; order: string[]; panels: Multiples['panels'] } | null>(null)
  const moved = useRef(false)
  const reduceMotion = useReducedMotion()
  const order = drag.current?.panels === grid.panels && previewOrder ? previewOrder : savedOrder

  const finishDrag = (cancelled: boolean) => {
    const current = drag.current
    drag.current = null
    setPreviewOrder(null)
    window.setTimeout(() => { moved.current = false }, 0)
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
    {scope === 'setup' && <button className={`multiples-overview ${selected === null ? 'active' : ''}`} onClick={() => onSelect(null)} aria-pressed={selected === null}>Вся композиция <span>{count} графиков</span></button>}
    {(scope === 'setup' || scope === 'layout') && <section className="settings-group multiples-layout" aria-label="Расположение графиков">
      <header><h3>Расположение графиков</h3><p>Выберите раскладку или задайте свою.</p></header><div>
      <div className="multiples-presets" aria-label="Раскладка графиков">{[[2, 1], [1, 2], [2, 2], [3, 1], [1, 3], [3, 2], [2, 3], [4, 2]].map(([columns, rows]) => <button key={`${columns}-${rows}`} aria-label={`${columns} ${columns === 1 ? 'колонка' : columns < 5 ? 'колонки' : 'колонок'}, ${rows} ${rows === 1 ? 'ряд' : 'ряда'}`} aria-pressed={grid.columns === columns && grid.rows === rows} onClick={() => onChange(resizeMultiples(grid, columns, rows))}><span className="multiples-mini-grid" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>{Array.from({ length: columns * rows }, (_, index) => <i key={index}/>)}</span><small>{columns} × {rows}</small></button>)}</div>
      <div className="multiples-dimensions"><label>Колонки<NumberInput min={1} max={Math.max(MAX_MULTIPLES_COLUMNS, grid.columns)} value={grid.columns} onValueChange={(columns) => onChange(resizeMultiples(grid, columns, grid.rows))}/></label><label>Ряды<NumberInput min={1} max={Math.max(6, grid.rows)} value={grid.rows} onValueChange={(rows) => onChange(resizeMultiples(grid, grid.columns, rows))}/></label>{scope === 'layout' && <label><SettingLabel clip="multiples-gap" text="Меняет расстояние между ячейками. Поля внутри каждого графика задаются отдельно.">Интервал, px</SettingLabel><NumberInput aria-label="Интервал, px" min={0} max={80} value={grid.gap} onValueChange={(gap) => patch({ gap: Math.max(0, Math.min(80, gap)) })}/></label>}</div>
      {scope === 'layout' && <><SettingsCheckbox ariaLabel="Поля внутри отдельных графиков" isSelected={grid.usePanelMargins ?? false} onChange={(usePanelMargins) => patch({ usePanelMargins })}><SettingLabel clip="multiples-margins" text="Учитывает поля каждого графика внутри его ячейки. Интервал между ячейками задаётся отдельно.">Поля внутри отдельных графиков</SettingLabel></SettingsCheckbox>
      <SettingsCheckbox ariaLabel="Выровнять области построения" isSelected={grid.alignPlots ?? false} onChange={(alignPlots) => patch({ alignPlots })}><SettingLabel clip="multiples-align" text="Совмещает границы областей данных в одном ряду или колонке, даже если заголовки и подписи занимают разное место.">Выровнять области построения</SettingLabel></SettingsCheckbox>
      {grid.alignPlots && <small>Границы областей построения совпадают внутри каждого ряда и колонки.</small>}
      <SettingsCheckbox ariaLabel="Сопоставимые элементы графиков" isSelected={grid.equalCategorySpacing ?? false} onChange={(equalCategorySpacing) => patch({ equalCategorySpacing, ...(equalCategorySpacing && automaticRowHeights ? { rowWeights: undefined } : {}) })}>
        <SettingLabel clip={hasWaffles ? "multiples-waffles" : "multiples-spacing"} text="Уравнивает толщину горизонтальных полос и интервалы между ними. У вафельных диаграмм уравнивает размер квадратов и промежутки.">Сопоставимые элементы графиков</SettingLabel>
      </SettingsCheckbox>
      {grid.equalCategorySpacing && <p className="multiples-layout-hint">У горизонтальных графиков высота ряда зависит от числа категорий. У вафель размер квадратов общий, а верхний край выравнивается в каждом ряду.</p>}</>}
      <p className="multiples-layout-hint" role="status">{count} графиков · {grid.panels.length - count} свободных мест. При смене раскладки графики сохраняются.</p>
      {scope === 'layout' && <div className="multiples-proportions"><p><SettingLabel clip="multiples-proportions" text="Перетаскивайте разделитель, чтобы дать больше места соседней колонке или ряду. Общий размер холста сохраняется.">Пропорции колонок и рядов</SettingLabel></p>{(grid.columnWeights || grid.rowWeights) && <button type="button" className="button" onClick={() => patch({ columnWeights: undefined, rowWeights: undefined, ...(automaticRowHeights ? { equalCategorySpacing: false } : {}) })}>Сбросить пропорции</button>}</div>}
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
            return <div className="series-label-card" key={item.id}>
              <SettingsCheckbox className="series-label-toggle" isSelected={override?.visible !== false} onChange={(visible) => update({ visible })}>
                <span className="shared-legend-item-swatch" style={{ backgroundColor: item.color }} aria-hidden="true"/><strong>{override?.label?.trim() || item.label}</strong>
              </SettingsCheckbox>
              {override?.visible !== false && <label>Подпись<input className="text-input" value={override?.label ?? ''} placeholder={item.label} onChange={(event) => update({ label: event.target.value })}/></label>}
            </div>
          })}</div>}
          {scaleReference && <>
            <small>Шкала задаёт цвета всех теплокарт. Автоматические границы учитывают данные всех панелей.</small>
            <HeatmapScaleFields config={scaleAppearance} patch={patchScale}/>
            <HeatmapMissingFields config={scaleAppearance} patch={patchScale}/>
          </>}
          {hasHeatmaps && !scaleReference && <small>Для общей цветовой шкалы укажите одинаковые единицы и преобразования значений в настройках теплокарт.</small>}
        </>}
      </div>
    </details>}
    {scope === 'shared' && <details className="settings-group multiples-layout multiples-shared">
      <summary>Общие шкалы и категории</summary>
      <div>
        <SettingsCheckbox ariaLabel="Общая шкала значений" isSelected={grid.sharedValueScale ?? false} onChange={(sharedValueScale) => patch({ sharedValueScale })}><SettingLabel clip="multiples-value-scale" text="Применяет общий диапазон к графикам с совместимыми шкалами. Одинаковая высота или длина теперь означает одинаковое значение.">Общая шкала значений</SettingLabel></SettingsCheckbox>
        {grid.sharedValueScale && <><p>Один диапазон для сопоставимых показателей. Для горизонтальных столбцов это горизонтальная числовая ось.</p><div className="multiples-dimensions"><label>Минимум<OptionalNumberInput value={grid.valueMin} onValueChange={(valueMin) => patch({ valueMin })}/></label><label>Максимум<OptionalNumberInput value={grid.valueMax} onValueChange={(valueMax) => patch({ valueMax })}/></label><label>Шаг<OptionalNumberInput min={0} value={grid.valueStep} onValueChange={(valueStep) => patch({ valueStep: valueStep != null && valueStep > 0 ? valueStep : null })}/></label></div><small>Пустые поля — диапазон по данным всех панелей. Разные единицы и типы шкал объединяются отдельно.</small></>}
        <SettingsCheckbox ariaLabel="Общий период / диапазон X" isSelected={grid.sharedXScale ?? false} onChange={(sharedXScale) => patch({ sharedXScale })}><SettingLabel clip="multiples-x-scale" text="Задаёт общий период или числовой диапазон X. У сетки из данных также выравнивает категории между панелями.">Общий период / диапазон X</SettingLabel></SettingsCheckbox>
        {grid.sharedXScale && <small>Синхронизируются период или числовая ось X. В сетке из данных пропущенные категории оставляют пустые места.</small>}
        {(grid.sharedValueScale || grid.sharedXScale) && <><label><SettingLabel clip="multiples-scale-labels" text="Оставляет числа у всех графиков или убирает повторы внутри сетки. Диапазоны и линии сетки сохраняются.">Подписи общих шкал</SettingLabel><select aria-label="Подписи общих шкал" value={grid.sharedScaleLabels ?? 'all'} onChange={(event) => patch({ sharedScaleLabels: event.target.value as Multiples['sharedScaleLabels'] })}><option value="all">У каждого графика</option><option value="left">Вертикальные — только слева</option><option value="bottom">Горизонтальные — только снизу</option><option value="outer">Только слева и снизу</option></select></label><small>{grid.sharedScaleLabels === 'outer' ? 'Вертикальные подписи остаются слева, горизонтальные — снизу. Линии сетки сохраняются во всех графиках.' : grid.sharedScaleLabels === 'left' ? 'Подписи вертикальной шкалы значений остаются у первого графика каждого ряда. Горизонтальные шкалы сохраняются.' : grid.sharedScaleLabels === 'bottom' ? 'Подписи общих горизонтальных шкал остаются у нижнего графика каждой колонки. Вертикальные шкалы сохраняются.' : 'Подписи отображаются согласно настройкам каждого графика. Сетка и диапазоны сохраняются во всех панелях.'}</small></>}
        <SettingsCheckbox ariaLabel="Общие подписи категорий" isSelected={grid.sharedCategoryLabels ?? false} onChange={(sharedCategoryLabels) => patch({ sharedCategoryLabels })}><SettingLabel clip="multiples-category-labels" text="У горизонтальных графиков с одним полем категорий оставляет общие подписи слева. Порядок задаёт первый график в ряду.">Общие подписи категорий</SettingLabel></SettingsCheckbox>
        {grid.sharedCategoryLabels && <small>Для горизонтальных графиков с одним полем категорий: подписи слева от сетки, порядок — как у первого графика в каждом ряду.</small>}
      </div>
    </details>}
    {scope === 'graphs' && table && source && count > 1 && <CopyPanelAppearance key={source.id} grid={grid} table={table} sourceId={source.id} onChange={onChange}/>}
    {(scope === 'setup' || scope === 'graphs') && <div className="multiples-manage"><Reorder.Group as="div" axis="y" values={order} className="multiples-panel-list" aria-label="Графики композиции" onReorder={(ids) => {
      if (!drag.current) return
      drag.current.order = ids
      setPreviewOrder(ids)
    }}>{order.map((id, position) => {
      const row = byId.get(id)
      if (!row) return null
      const { panel, index } = row
      const positionNumber = occupied[position].index + 1
      return <Reorder.Item as="div" key={id} value={id} className={selected === index ? 'selected' : ''} dragListener={count > 1}
        dragMomentum={false} dragElastic={0} transition={{ layout: { duration: reduceMotion ? 0 : .15, ease: 'easeOut' } }}
        whileDrag={{ zIndex: 2, boxShadow: '0 0 0 1px var(--line)' }}
        onPointerDownCapture={(event) => {
          if ((event.target as Element).closest('.multiples-panel-actions')) event.stopPropagation()
          else moved.current = false
        }}
        onDragStart={() => { drag.current = { id, order, panels: grid.panels }; moved.current = true }}
        onDragEnd={(event) => finishDrag(event.type === 'pointercancel')}>
      <button className="multiples-panel-name" aria-pressed={selected === index} onClick={() => { if (!moved.current) onSelect(index) }}><span>{positionNumber}</span><span><strong>{panel.config.title || `График ${index + 1}`}</strong><small>{getChartPlugin(panel.config.kind).label}</small></span></button>
      <div className="multiples-panel-actions"><button aria-label={`Переместить график ${index + 1} назад`} disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={14}/></button><button aria-label={`Переместить график ${index + 1} вперёд`} disabled={index === grid.panels.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={14}/></button><button aria-label={`Дублировать график ${index + 1}`} onClick={() => duplicate(index)}><Copy size={14}/></button><button aria-label={`Удалить график ${index + 1}`} onClick={() => { onChange({ ...grid, panels: grid.panels.map((item, position) => position === index ? null : item) }); if (selected === index) onSelect(null) }}><Trash2 size={14}/></button></div>
    </Reorder.Item>})}</Reorder.Group>
    <button className="multiples-add button" onClick={() => onAdd(grid.panels.findIndex((panel) => !panel) < 0 ? grid.panels.length : grid.panels.findIndex((panel) => !panel))}><Plus size={15}/>Добавить график</button></div>}
  </section>
}

const appearanceGroupIds = Object.keys(panelAppearanceGroups) as PanelAppearanceGroup[]

function CopyPanelAppearance({ grid, table, sourceId, onChange }: { grid: Multiples; table: DataTable; sourceId: string; onChange: Props['onChange'] }) {
  const [groups, setGroups] = useState(appearanceGroupIds)
  const [selected, setSelected] = useState<string[]>([])
  const [applied, setApplied] = useState(false)
  const targets = grid.panels.flatMap((panel, index) => panel && panel.id !== sourceId ? [{ panel, index }] : [])
  const targetIds = targets.flatMap(({ panel }) => selected.includes(panel.id) ? [panel.id] : [])
  return <details className="settings-group multiples-copy-appearance">
    <summary><Copy size={16} aria-hidden="true"/><span>Копировать оформление в другие графики</span><ChevronDown className="multiples-copy-chevron" size={16} aria-hidden="true"/></summary>
    <div>
      <fieldset><legend>Что перенести</legend>
        {appearanceGroupIds.map((group) => <SettingsCheckbox key={group} isSelected={groups.includes(group)} onChange={(checked) => {
          setGroups((current) => checked ? [...current, group] : current.filter((item) => item !== group))
          setApplied(false)
        }}>{panelAppearanceGroups[group].label}</SettingsCheckbox>)}
      </fieldset>
      <fieldset><legend>Куда применить</legend>
        {targets.map(({ panel, index }) => <SettingsCheckbox key={panel.id} isSelected={selected.includes(panel.id)} onChange={(checked) => {
          setSelected((current) => checked ? [...current, panel.id] : current.filter((id) => id !== panel.id))
          setApplied(false)
        }}>{index + 1}. {panel.config.title || 'График'}</SettingsCheckbox>)}
      </fieldset>
      <button className="button" type="button" disabled={!groups.length || !targetIds.length} onClick={() => {
        onChange((current) => copyMultiplesAppearance(table, current, sourceId, targetIds, groups))
        setApplied(true)
      }}>Применить оформление</button>
      {applied && <small role="status">Оформление применено</small>}
    </div>
  </details>
}
