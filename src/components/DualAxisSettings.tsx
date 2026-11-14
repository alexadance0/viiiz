import { ChevronDown } from 'lucide-react'
import { PercentControl } from './PercentControl'
import { Fragment, useState, type ReactNode } from 'react'
import { Tabs } from '@heroui/react'
import type { ChartConfig, ChartSeriesSelection, DualAxisSide, TimeFrequency } from '../core/types'
import { dualAxisLayerConfig, dualAxisSettings, dualAxisSide, updateDualAxisOverrides } from '../features/chart-types/dual-axis/config'
import { AxisScaleFields } from './AxisScaleSettings'
import { NumberInput, OptionalNumberInput } from './NumberInput'
import { NumberAffixSettings, NumberFormatSettings } from './NumberFormatSettings'
import { ColorControl } from './PickerControls'
import { TextStyleEditor } from './TextStyleEditor'
import { SettingsCheckbox } from './SettingsCheckbox'
import { BarLayoutSettings } from './BarLayoutSettings'
import { BarSelectionControls } from './BarSelectionControls'
import { LineAppearanceFields } from './LineAppearanceSettings'
import { SeriesOrderList } from './SeriesOrderList'
import './DualAxisSettings.css'

type Props = { config: ChartConfig; names: string[]; onChange(config: ChartConfig): void }
interface AppearanceProps {
  config: ChartConfig
  series: ChartSeriesSelection[]
  selected?: string
  xKind: 'date' | 'number' | 'other'
  onChange(config: ChartConfig): void
  onSelect(series: ChartSeriesSelection): void
  onClear(): void
  onMove(name: string, index: number): void
  actions(name: string): ReactNode
}

export function DualAxisAppearanceSettings({ config, series, selected, xKind, onChange, onSelect, onClear, onMove, actions }: AppearanceProps) {
  const settings = dualAxisSettings(config)
  const names = series.map((item) => item.name)
  return <div className="dual-axis-appearance">
    {(['left', 'right'] as const).map((side) => {
      const group = settings[side]
      const assigned = series.filter((item) => dualAxisSide(config, item.name, names) === side)
      const layer = dualAxisLayerConfig(config, side)
      const patchGroup = (values: Partial<typeof group>) => onChange({ ...config, dualAxis: { ...settings, [side]: { ...group, ...values } } })

      return <section className="dual-axis-series-group dual-axis-appearance-group" key={side} aria-label={`${side === 'left' ? 'Левая' : 'Правая'} шкала · оформление`}>
        <h4><span>{side === 'left' ? 'Левая шкала' : 'Правая шкала'}</span>{' '}<span className="dual-axis-layer-type">{group.type === 'line' ? 'Линии' : group.type === 'bar' ? 'Столбцы' : 'Области'}</span></h4>
        {assigned.length ? <>
          <details className="dual-axis-common-options"><summary><span>Для всех {group.type === 'line' ? 'линий' : group.type === 'bar' ? 'столбцов' : 'областей'}</span><ChevronDown size={16} aria-hidden="true"/></summary><div className="settings-group dual-axis-group-options">
            {group.type === 'line' ? <><label>Форма линии<select value={group.interpolation} onChange={(event) => patchGroup({ interpolation: event.target.value as typeof group.interpolation })}><option value="linear">Прямая</option><option value="spline">Сглаженная</option><option value="step">Ступенчатая</option></select></label>{group.interpolation === 'step' && <label>Положение ступени<select value={group.stepPosition ?? config.stepPosition} onChange={(event) => patchGroup({ stepPosition: event.target.value as 'start' | 'end' })}><option value="start">В начале интервала</option><option value="end">В конце интервала</option></select></label>}</> : <label>Расположение {group.type === 'bar' ? 'столбцов' : 'областей'}<select value={group.stacking} onChange={(event) => patchGroup({ stacking: event.target.value as typeof group.stacking })}><option value="none">{group.type === 'bar' ? 'Рядом' : 'С перекрытием'}</option><option value="stacked">С накоплением</option><option value="normalized">С накоплением до 100%</option></select></label>}
            {group.type === 'bar' && <BarLayoutSettings inline config={config} names={assigned.map((item) => item.name)} xKind={xKind} onChange={onChange}/>}
          </div></details>
          <SeriesOrderList series={assigned} selected={selected} onSelect={(item) => { if (selected === item.name) onClear(); else onSelect(item) }} onMove={(name, index) => { const target = assigned[index]; if (target) onMove(name, names.indexOf(target.name)) }} renderDetails={(row) => {
            const patchStyle = (values: Partial<ChartConfig['seriesStyles'][string]>) => onChange({ ...config, seriesStyles: { ...config.seriesStyles, [row.name]: { ...config.seriesStyles[row.name], ...values } } })
            return <section tabIndex={-1} className={`settings-group dual-axis-series-editor${selected === row.name ? ' series-editor' : ''}`}>
            <h3 className="sr-only">{row.name}</h3>
            <button type="button" hidden data-settings-search-open onClick={() => onSelect(row)}/>
            <div>
              {group.type === 'bar' ? <BarSelectionControls config={layer} element={null} series={row} color={row.color} onElementChange={() => undefined} onSeriesChange={patchStyle}/> : <>
                <label>Цвет ряда<ColorControl value={config.seriesStyles[row.name]?.color ?? row.color} onChange={(color) => patchStyle({ color })}/></label>
                {group.type === 'area' && <fieldset className="dual-axis-fill-fields"><legend>Заливка области</legend><PercentControl label="Непрозрачность заливки, %" min={0} max={100} value={Math.round((config.seriesStyles[row.name]?.fillOpacity ?? config.areaFillOpacity ?? 1) * 1000) / 10} onValueChange={(value) => patchStyle({ fillOpacity: value / 100 })}/></fieldset>}
                <fieldset className="dual-axis-line-fields"><legend>{group.type === 'area' ? 'Контур и маркеры' : 'Линия и маркеры'}</legend><LineAppearanceFields config={layer} name={row.name} color={row.color} onChange={patchStyle}/></fieldset>
              </>}
              <div className="dual-axis-style-actions">{actions(row.name)}
              <button type="button" className="reset-element" onClick={() => onChange({ ...config, seriesStyles: { ...config.seriesStyles, [row.name]: { dualAxisSide: side } } })}>Сбросить оформление ряда</button></div>
            </div>
          </section>
          }}/>
        </> : <p className="dual-axis-empty">На этой шкале пока нет рядов. Добавьте их на этапе выбора графика.</p>}
      </section>
    })}
    <details className="settings-group dual-axis-missing-settings"><summary>Пропуски в данных</summary><div><label>Обработка пропусков<select value={config.missingMode} onChange={(event) => onChange({ ...config, missingMode: event.target.value as ChartConfig['missingMode'] })}><option value="gap">Оставлять разрывы</option><option value="zero">Заменять нулём</option><option value="connect">Соединять соседние точки</option></select></label><small>Для всех рядов на обеих шкалах.</small></div></details>
  </div>
}

export type DualAxisTarget = 'common' | 'x' | DualAxisSide

export function DualAxisAxesSettings({ config, onChange, xKind, frequency, target, onTargetChange }: Omit<Props, 'names'> & { xKind: 'date' | 'number' | 'other'; frequency?: TimeFrequency; target?: DualAxisTarget; onTargetChange?(target: DualAxisTarget): void }) {
  const [localTarget, setLocalTarget] = useState<DualAxisTarget>('common')
  const activeTarget = target ?? localTarget
  const settings = dualAxisSettings(config)
  const independent = settings.tickAlignment === 'independent'
  const axes = (['left', 'right'] as const).map((side) => dualAxisLayerConfig(config, side))
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  return <>
    <Tabs className="settings-tabs dual-axis-target-tabs" selectedKey={activeTarget} onSelectionChange={(key) => (onTargetChange ?? setLocalTarget)(String(key) as DualAxisTarget)}>
      <Tabs.ListContainer><Tabs.List aria-label="Объект настройки осей">{([['common', 'Общие'], ['x', 'Ось X'], ['left', 'Левая'], ['right', 'Правая']] as const).map(([id, label]) => <Tabs.Tab id={id} key={id}><Tabs.Indicator/>{label}</Tabs.Tab>)}</Tabs.List></Tabs.ListContainer>
    </Tabs>
    {activeTarget === 'common' && <>
    <details className="settings-group"><summary>Общие настройки шкал</summary><div>
      <label>Заголовки шкал<select value={settings.axisTitlePosition} onChange={(event) => patch({ dualAxis: { ...settings, axisTitlePosition: event.target.value as 'top' | 'side' } })}><option value="top">Горизонтально над шкалами</option><option value="side">Вертикально сбоку</option></select></label>
      <label>Деления<select disabled={(['left', 'right'] as const).some((side) => dualAxisLayerConfig(config, side).yAxisScaleType === 'log')} value={settings.tickAlignment} onChange={(event) => patch({ dualAxis: { ...settings, tickAlignment: event.target.value as typeof settings.tickAlignment } })}><option value="independent">Независимые</option><option value="aligned">На одной высоте</option></select></label>
      <small>{independent ? 'При независимых делениях горизонтальная сетка отключена, засечки включены на обеих шкалах.' : 'Выравнивание делений сохраняет диапазоны. Единицы измерения и относительный рост остаются разными.'}</small>
      <label>Сетка по шкале<select disabled={independent} value={settings.gridSide} onChange={(event) => patch({ dualAxis: { ...settings, gridSide: event.target.value as DualAxisSide } })}><option value="left">Левой</option><option value="right">Правой</option></select></label>
      {axes.some((axis) => axis.showYAxisLabels !== false) && <SettingsCheckbox
        isSelected={axes.some((axis) => axis.valueAxisLabelPlacement === 'above-grid')}
        onChange={(enabled) => patch({
          valueAxisLabelPlacement: enabled ? 'above-grid' : 'outside',
          dualAxis: {
            ...settings,
            left: { ...settings.left, axis: { ...settings.left.axis, valueAxisLabelPlacement: undefined } },
            right: { ...settings.right, axis: { ...settings.right.axis, valueAxisLabelPlacement: undefined } },
          },
        })}
      >Подписи над линиями сетки</SettingsCheckbox>}
      <SettingsCheckbox isSelected={settings.matchColors} onChange={(matchColors) => patch({ dualAxis: { ...settings, matchColors } })}>Цвет оси как у ряда</SettingsCheckbox>
      <small>Если на стороне несколько цветов, ось использует свой обычный цвет.</small>
    </div></details>
    <details className="settings-group"><summary>Оформление всех осей</summary><div>
      <label>Цвет осей<ColorControl value={config.axisLineColor} onChange={(axisLineColor) => patch({ axisLineColor })}/></label>
      <label>Толщина осей, px<NumberInput min="0.5" max="8" step="0.5" value={config.axisLineWidth} onValueChange={(axisLineWidth) => patch({ axisLineWidth })}/></label>
      <label>Тип линии осей<select value={config.axisLineType} onChange={(event) => patch({ axisLineType: event.target.value as ChartConfig['axisLineType'] })}><option value="solid">Сплошная</option><option value="dashed">Пунктирная</option><option value="dotted">Точечная</option></select></label>
      <label>Длина засечек, px<NumberInput min={independent ? "1" : "0"} max="30" value={independent ? Math.max(1, config.tickLength) : config.tickLength} onValueChange={(tickLength) => patch({ tickLength })}/></label>

    </div></details>
    </>}
    {(['left', 'right'] as const).filter((side) => side === activeTarget).map((side) => {
      const axis = dualAxisLayerConfig(config, side), apply = (next: ChartConfig) => onChange(updateDualAxisOverrides(config, side, next))
      const normalized = settings[side].type !== 'line' && settings[side].stacking === 'normalized'
      return <Fragment key={side}>
      {!normalized && <details className="settings-group dual-axis-scale"><summary>Диапазон шкалы</summary><div>
        {settings[side].type === 'line' && <label>Тип шкалы<select value={axis.yAxisScaleType} onChange={(event) => {
          const next = updateDualAxisOverrides(config, side, { ...axis, yAxisScaleType: event.target.value as 'linear' | 'log', yAxisMin: null, yAxisMax: null, yAxisStep: null })
          if (event.target.value === 'log') next.dualAxis = { ...next.dualAxis!, tickAlignment: 'independent' }
          onChange(next)
        }}><option value="linear">Линейная</option><option value="log">Логарифмическая</option></select></label>}
        <div className="fred-grid"><label>Минимум<OptionalNumberInput disabled={axis.yAxisScaleType === 'log'} value={axis.yAxisMin} onValueChange={(yAxisMin) => apply({ ...axis, yAxisMin })}/></label><label>Максимум<OptionalNumberInput disabled={axis.yAxisScaleType === 'log'} value={axis.yAxisMax} onValueChange={(yAxisMax) => apply({ ...axis, yAxisMax })}/></label></div>
        <label>Шаг шкалы<OptionalNumberInput disabled={settings.tickAlignment === 'aligned' || axis.yAxisScaleType === 'log'} min={0} value={axis.yAxisStep} onValueChange={(yAxisStep) => apply({ ...axis, yAxisStep: yAxisStep != null && yAxisStep > 0 ? yAxisStep : null })}/></label>
        {settings[side].type !== 'line' && <small>Шкала столбцов и областей включает ноль.</small>}
        <button type="button" className="reset-element" onClick={() => apply({ ...axis, yAxisMin: null, yAxisMax: null, yAxisStep: null })}>Автоматический диапазон</button>
      </div></details>}
      <details className="settings-group dual-axis-axis-appearance"><summary>Оформление шкалы</summary><div>
        <SettingsCheckbox isSelected={axis.showYAxisLabels ?? true} onChange={(showYAxisLabels) => apply({ ...axis, showYAxisLabels })}>Подписи делений</SettingsCheckbox>
        <SettingsCheckbox isSelected={axis.showYAxisLine} onChange={(showYAxisLine) => apply({ ...axis, showYAxisLine })}>Линия оси</SettingsCheckbox>
        <SettingsCheckbox isDisabled={independent} isSelected={axis.showYTicks} onChange={(showYTicks) => apply({ ...axis, showYTicks })}>Засечки</SettingsCheckbox>
        <SettingsCheckbox isSelected={axis.showYAxisTitle} onChange={(showYAxisTitle) => apply({ ...axis, showYAxisTitle })}>Показывать заголовок шкалы</SettingsCheckbox>
        {axis.showYAxisTitle && <label>Текст заголовка<input value={axis.yAxisTitle} onChange={(event) => apply({ ...axis, yAxisTitle: event.target.value })}/></label>}
        <TextStyleEditor inline label="Заголовок шкалы" value={axis.yAxisTitleText ?? axis.axisTitleText} customFonts={config.customFonts} onChange={(yAxisTitleText) => apply({ ...axis, yAxisTitleText })}/>
        <TextStyleEditor inline label="Подписи шкалы" value={axis.yAxisLabelText ?? axis.axisLabelText} customFonts={config.customFonts} onChange={(yAxisLabelText) => apply({ ...axis, yAxisLabelText })}/>
        <div className="fred-grid"><label>Отступ подписей, px<NumberInput min="0" max="80" value={axis.yAxisLabelGap ?? 8} onValueChange={(yAxisLabelGap) => apply({ ...axis, yAxisLabelGap })}/></label><label>Отступ заголовка, px<NumberInput min="0" max="120" value={axis.yAxisTitleGap} onValueChange={(yAxisTitleGap) => apply({ ...axis, yAxisTitleGap })}/></label></div>
      </div></details>
      <NumberFormatSettings config={axis} onChange={apply}/>
      <NumberAffixSettings config={axis} hideXAxis onChange={apply}/>
      </Fragment>
    })}
    {activeTarget === 'x' && <>
    <details className="settings-group axis-layout-settings"><summary>Положение и подписи</summary><div>
      <label>Положение<select value={config.xAxisPosition} onChange={(event) => patch({ xAxisPosition: event.target.value as ChartConfig['xAxisPosition'] })}><option value="bottom">Снизу</option><option value="top">Сверху</option></select></label>
      <SettingsCheckbox isSelected={config.showXAxisLabels ?? true} onChange={(showXAxisLabels) => patch({ showXAxisLabels })}>Подписи оси X</SettingsCheckbox>
      <SettingsCheckbox isSelected={config.showXAxisTitle} onChange={(showXAxisTitle) => patch({ showXAxisTitle })}>Показывать заголовок оси X</SettingsCheckbox>
      {config.showXAxisTitle && <label>Текст заголовка<input value={config.xAxisTitle} onChange={(event) => patch({ xAxisTitle: event.target.value })}/></label>}
    </div></details>
    <details className="settings-group dual-axis-axis-appearance"><summary>Оформление оси X</summary><div>
      <TextStyleEditor inline label="Заголовок оси X" value={config.xAxisTitleText ?? config.axisTitleText} customFonts={config.customFonts} onChange={(xAxisTitleText) => patch({ xAxisTitleText })}/>
      <TextStyleEditor inline label="Подписи оси X" value={config.xAxisLabelText ?? config.axisLabelText} customFonts={config.customFonts} onChange={(xAxisLabelText) => patch({ xAxisLabelText })}/>
      <div className="fred-grid"><label>Отступ подписей, px<NumberInput min="0" max="80" value={config.xAxisLabelGap ?? 8} onValueChange={(xAxisLabelGap) => patch({ xAxisLabelGap })}/></label><label>Отступ заголовка, px<NumberInput min="0" max="120" value={config.xAxisTitleGap} onValueChange={(xAxisTitleGap) => patch({ xAxisTitleGap })}/></label></div>
    </div></details>
    <details className="settings-group axis-line-settings"><summary>Линии и засечки</summary><div>
      <SettingsCheckbox isSelected={config.showXAxisLine} onChange={(showXAxisLine) => patch({ showXAxisLine })}>Линия оси X</SettingsCheckbox>
      <SettingsCheckbox isSelected={config.showXTicks} onChange={(showXTicks) => patch({ showXTicks })}>Засечки оси X</SettingsCheckbox>
    </div></details>
    <details className="settings-group axis-scale-settings"><summary>Шкала и диапазон</summary><div>
      <AxisScaleFields config={config} xKind={xKind} frequency={frequency} hideValueAxis onChange={onChange}/>
    </div></details>
    {xKind === 'number' && <details className="settings-group number-affix-settings"><summary>Префиксы и суффиксы</summary><div>
      <label>Префикс оси X<input value={config.xAxisNumberPrefix ?? ''} onChange={(event) => patch({ xAxisNumberPrefix: event.target.value })}/></label>
      <label>Суффикс оси X<input value={config.xAxisNumberSuffix ?? ''} onChange={(event) => patch({ xAxisNumberSuffix: event.target.value })}/></label>
      <label>Где показывать аффиксы<select value={config.xAxisAffixScope ?? 'all'} onChange={(event) => patch({ xAxisAffixScope: event.target.value as ChartConfig['xAxisAffixScope'] })}><option value="all">На всех делениях</option><option value="first">На первом</option><option value="last">На последнем</option><option value="edges">На первом и последнем</option></select></label>
    </div></details>}
    </>}
  </>
}

export function DualAxisLegendSettings({ config, onChange }: Omit<Props, 'names'>) {
  const settings = dualAxisSettings(config)
  return <>
    <label>Размещение рядов<select value={settings.legendLayout} onChange={(event) => onChange({ ...config, dualAxis: { ...settings, legendLayout: event.target.value as 'split' | 'combined' } })}><option value="split">По сторонам своих шкал</option><option value="combined">Вместе, друг под другом</option></select></label>
    <label>Обозначение шкал<select value={settings.legendLabels} onChange={(event) => onChange({ ...config, dualAxis: { ...settings, legendLabels: event.target.value as 'none' | 'series' | 'groups', legendSideLabels: event.target.value !== 'none' } })}><option value="groups">Заголовки «Левая:» и «Правая:»</option><option value="series">Возле каждого ряда</option><option value="none">Без обозначений</option></select></label>
  </>
}
