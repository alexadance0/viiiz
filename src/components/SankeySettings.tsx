import { Tabs } from '@heroui/react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { PercentControl } from './PercentControl'
import type { ChartConfig, ChartElementSelection, DataTable } from '../core/types'
import { ColorControl } from './PickerControls'
import { NumberInput } from './NumberInput'
import { SettingsCheckbox } from './SettingsCheckbox'
import { TextStyleEditor } from './TextStyleEditor'
import { clearSankeyColors, sankeyGraph, sankeyNodeColor, sankeyNodeKey } from '../features/chart-types/sankey/model'

type Props = { config: ChartConfig; onChange(config: ChartConfig): void }

function SankeyFlowColorFields({ config, onChange }: Props) {
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const customLinks = Object.entries(config.elementStyles).some(([key, style]) => key.startsWith('sankey-link:') && style.color != null)
  return <div className="sankey-link-colors">
      <label>Цвет потоков<select value={config.sankeyLinkColor ?? 'source'} onChange={(event) => patch({ sankeyLinkColor: event.target.value as ChartConfig['sankeyLinkColor'] })}><option value="source">От узла, из которого выходит поток</option><option value="target">От узла, в который входит поток</option><option value="single">Единый цвет</option></select></label>
      {config.sankeyLinkColor === 'single' && <label>Единый цвет потоков<ColorControl title="Единый цвет потоков" value={config.sankeyUniformLinkColor ?? config.color} swatches={config.palette} onChange={(sankeyUniformLinkColor) => patch({ sankeyUniformLinkColor })}/></label>}
      {customLinks && <>
        <small>У отдельных потоков заданы свои цвета.</small>
        <button type="button" className="reset-element" onClick={() => patch({ elementStyles: clearSankeyColors(config, 'link') })}>Применить общий цвет ко всем потокам</button>
      </>}
  </div>
}

const nodeGroups = [
  ['start', 'Начальные'], ['middle', 'Промежуточные'], ['end', 'Конечные'],
] as const

export function SankeyColorSettings({ config, table, onChange, palette, selectedNode }: Props & {
  table: DataTable
  palette: ReactNode
  selectedNode?: ChartElementSelection | null
}) {
  const { names, links } = sankeyGraph(table, config)
  const incoming = new Set(links.map(({ target }) => target))
  const outgoing = new Set(links.map(({ source }) => source))
  const rows = names.map((name, index) => ({ name, index, role: !incoming.has(name) ? 'start' : outgoing.has(name) ? 'middle' : 'end' }))
  const groups = nodeGroups.filter(([role]) => rows.some((row) => row.role === role))
  const [mode, setMode] = useState('nodes')
  const root = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!selectedNode) return
    setMode('nodes')
    const details = root.current?.closest('details')
    if (details) details.open = true
    const frame = requestAnimationFrame(() => {
      const control = root.current?.querySelector<HTMLElement>('[data-sankey-color-selected] .hero-color-trigger')
      control?.focus({ preventScroll: true })
      control?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [selectedNode])

  return <div ref={root} className="sankey-colors">
    <Tabs className="settings-tabs sankey-color-tabs" selectedKey={mode} onSelectionChange={(key) => setMode(String(key))}>
      <Tabs.ListContainer><Tabs.List aria-label="Цвета Санкей">
        <Tabs.Tab id="nodes"><Tabs.Indicator/>Узлы</Tabs.Tab>
        <Tabs.Tab id="links"><Tabs.Indicator/>Потоки</Tabs.Tab>
      </Tabs.List></Tabs.ListContainer>
    </Tabs>
    <section className="sankey-color-view" hidden={mode !== 'nodes'} data-settings-search-reveal>
      <h4 className="sr-only">Узлы</h4>
      <button type="button" hidden data-settings-search-open onClick={() => setMode('nodes')}/>
      {groups.map(([id, title]) => <section key={id} className="sankey-node-colors">
        <h4>{title} узлы</h4>
        <div className="series-color-list">{rows.filter((row) => row.role === id).map(({ name, index }) => {
          const key = sankeyNodeKey(name)
          const style = config.elementStyles[key]
          const label = style?.label?.replace(/\s+/g, ' ').trim() || name
          return <div className="series-color-row" key={key} data-sankey-color-selected={selectedNode?.key === key ? '' : undefined}>
            <span className="series-color-name" title={label}>{label}</span>
            <ColorControl title={`Цвет узла ${label}`} value={sankeyNodeColor(config, name, index)} swatches={config.palette} onChange={(color) => onChange({
              ...config, elementStyles: { ...config.elementStyles, [key]: { ...style, color } },
            })}/>
          </div>
        })}</div>
      </section>)}
      {palette}
    </section>
    <section className="sankey-color-view" hidden={mode !== 'links'} data-settings-search-reveal>
      <h4 className="sr-only">Потоки</h4>
      <button type="button" hidden data-settings-search-open onClick={() => setMode('links')}/>
      <SankeyFlowColorFields config={config} onChange={onChange}/>
    </section>
  </div>
}

export function SankeySettings({ config, onChange }: Props) {
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  return <>
    <details className="settings-group sankey-node-settings">
      <summary>Узлы</summary>
      <div>
        <label>{config.sankeyOrientation === 'vertical' ? 'Высота узлов, px' : 'Ширина узлов, px'}<NumberInput min="1" max="40" value={config.sankeyNodeWidth ?? 10} onValueChange={(sankeyNodeWidth) => patch({ sankeyNodeWidth })}/></label>
        <label>Промежуток между узлами, px<NumberInput min="0" max="100" value={config.sankeyNodeGap ?? 24} onValueChange={(sankeyNodeGap) => patch({ sankeyNodeGap })}/></label>
        <label>Конечные узлы<select value={config.sankeyNodeAlign ?? 'left'} onChange={(event) => patch({ sankeyNodeAlign: event.target.value as ChartConfig['sankeyNodeAlign'] })}><option value="left">На своём этапе</option><option value="justify">На последнем этапе</option></select></label>
      </div>
    </details>
    <details className="settings-group sankey-flow-settings">
      <summary>Потоки</summary>
      <div>
        <PercentControl label="Непрозрачность потоков, %" min={0} max={100} value={Math.round((config.sankeyLinkOpacity ?? .45) * 1000) / 10} onValueChange={(value) => patch({ sankeyLinkOpacity: value / 100 })}/>
        <label>Кривизна потоков, %<NumberInput min="0" max="100" value={Math.round((config.sankeyCurvature ?? .5) * 1000) / 10} onValueChange={(value) => patch({ sankeyCurvature: value / 100 })}/></label>
      </div>
    </details>
    <details className="settings-group sankey-label-settings">
      <summary>Подписи узлов</summary>
      <div>
        <SettingsCheckbox isSelected={config.sankeyShowNames ?? true} onChange={(sankeyShowNames) => patch({ sankeyShowNames })}>Показывать названия узлов</SettingsCheckbox>
        <SettingsCheckbox isSelected={config.showValues} onChange={(showValues) => patch({ showValues })}>Показывать значения узлов</SettingsCheckbox>
        <label>Значения в подписях<select value={config.sankeyValueFormat ?? 'absolute'} onChange={(event) => patch({ sankeyValueFormat: event.target.value as ChartConfig['sankeyValueFormat'] })}><option value="absolute">Значение</option><option value="percent">Доля, %</option><option value="both">Значение и доля, %</option></select></label>
        {config.sankeyValueFormat && config.sankeyValueFormat !== 'absolute' && <label>Основа долей<select value={config.sankeyPercentBase ?? 'total'} onChange={(event) => patch({ sankeyPercentBase: event.target.value as ChartConfig['sankeyPercentBase'] })}><option value="total">Весь начальный поток</option><option value="parent">Поток предыдущих узлов</option></select></label>}
        <small>{config.sankeyValueFormat && config.sankeyValueFormat !== 'absolute'
          ? config.sankeyPercentBase === 'parent'
            ? 'Доля считается от суммы объёмов предыдущих узлов. Для начальных узлов используется общий поток.'
            : 'Доля считается от суммы исходящих связей начальных узлов.'
          : 'Значение узла — большая из сумм входящих и исходящих потоков.'}</small>
        <label>Расположение подписей<select value={config.sankeyLabelPosition ?? 'outside'} onChange={(event) => patch({ sankeyLabelPosition: event.target.value as ChartConfig['sankeyLabelPosition'] })}><option value="outside">Снаружи у крайних узлов</option><option value="inside">Внутри потоков</option></select></label>
        <SettingsCheckbox isSelected={config.sankeyCompactLabels ?? false} onChange={(sankeyCompactLabels) => patch({ sankeyCompactLabels })}>Компактные подписи крайних узлов</SettingsCheckbox>
        <SettingsCheckbox isSelected={config.sankeyLabelColorByCategory ?? false} onChange={(sankeyLabelColorByCategory) => patch({ sankeyLabelColorByCategory })}>Цвет подписей как у узлов</SettingsCheckbox>
        <TextStyleEditor label="Стиль подписей" value={config.valueText} customFonts={config.customFonts} onChange={(valueText) => patch({ valueText })}/>
        <small>Нажмите на узел на холсте, чтобы изменить его подпись. Enter добавляет перенос строки.</small>
      </div>
    </details>
  </>
}
