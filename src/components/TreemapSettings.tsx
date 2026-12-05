import { ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import type { ChartConfig } from '../core/types'
import type { TreemapNodeScene } from '../entities/chart/model/ChartScene'
import { NumberInput } from './NumberInput'
import { ColorControl } from './PickerControls'
import { SettingsCheckbox } from './SettingsCheckbox'
import { TextStyleEditor } from './TextStyleEditor'
import './TreemapSettings.css'

export function TreemapColorSettings({ config, nodes, swatches, onChange }: {
  config: ChartConfig
  nodes: TreemapNodeScene[]
  swatches: string[]
  onChange(config: ChartConfig): void
}) {
  const listId = useId()
  const [expanded, setExpanded] = useState<string>()
  const colorPicker = (node: TreemapNodeScene, category?: TreemapNodeScene) => {
    const style = config.elementStyles[node.legacyKey]
    const setColor = (color: string) => onChange({
      ...config, elementStyles: { ...config.elementStyles, [node.legacyKey]: { ...style, color } },
    })
    return <ColorControl title={category ? `Цвет блока ${node.displayLabel} · ${category.displayLabel}` : `Цвет категории ${node.displayLabel}`}
      value={node.color} swatches={swatches} onChange={setColor}/>
  }

  return <fieldset className="treemap-category-colors">
    <legend>Цвета категорий</legend>
    <div className="series-color-list">
      {nodes.map((node, index) => {
        const open = expanded === node.id
        const blocksId = `${listId}-${index}`
        const label = <span className="series-color-name">{node.displayLabel}</span>
        return <div className="treemap-color-category" key={node.id}>
          <div className="series-color-row">
            {node.children.length ? <button type="button" className="treemap-color-disclosure" aria-expanded={open} aria-controls={blocksId}
              onClick={() => setExpanded(open ? undefined : node.id)}>{label}<ChevronDown size={16} aria-hidden="true"/></button> : label}
            {colorPicker(node)}
          </div>
          {node.children.length > 0 && <div id={blocksId} className="treemap-block-colors" hidden={!open}>
            {open && node.children.map((block) => <div className="series-color-row" key={block.id}>
              <span className="series-color-name">{block.displayLabel}</span>
              {colorPicker(block, node)}
            </div>)}
          </div>}
        </div>
      })}
    </div>
  </fieldset>
}

export function TreemapSettings({ config, onChange }: { config: ChartConfig; onChange(config: ChartConfig): void }) {
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const positions = [
    ['top-left', 'Сверху слева'], ['top-center', 'Сверху по центру'], ['top-right', 'Сверху справа'],
    ['center-left', 'По центру слева'], ['center', 'По центру'], ['center-right', 'По центру справа'],
    ['bottom-left', 'Снизу слева'], ['bottom-center', 'Снизу по центру'], ['bottom-right', 'Снизу справа'],
  ] as const
  const hierarchical = Boolean(config.treemapSubcategoryField)
  const leafLabels = <>
    <SettingsCheckbox isSelected={config.treemapShowLeafLabels ?? true} onChange={(treemapShowLeafLabels) => patch({ treemapShowLeafLabels, ...(!treemapShowLeafLabels ? { treemapShowLeafValues: false } : {}) })}>{hierarchical ? 'Показывать название блока' : 'Показывать название категории'}</SettingsCheckbox>
    <SettingsCheckbox isSelected={config.treemapShowLeafValues ?? config.showValues} onChange={(treemapShowLeafValues) => patch({ treemapShowLeafValues })}>{hierarchical ? 'Показывать значение блока' : 'Показывать значение категории'}</SettingsCheckbox>
    <label>Положение подписи<select value={config.treemapLabelPosition ?? 'bottom-right'} onChange={(event) => patch({ treemapLabelPosition: event.target.value as NonNullable<ChartConfig['treemapLabelPosition']> })}>{positions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
    <TextStyleEditor label={hierarchical ? 'Текст блоков' : 'Текст категорий'} value={config.treemapLeafText ?? config.valueText} customFonts={config.customFonts} onChange={(treemapLeafText) => patch({ treemapLeafText })}/>
  </>
  return <>
    <details className="settings-group treemap-layout-settings">
      <summary>Компоновка</summary>
      <div>
        <label>{hierarchical ? 'Промежуток между блоками внутри категории, px' : 'Промежуток между блоками, px'}<NumberInput min="0" max="16" value={config.treemapGap ?? 2} onValueChange={(treemapGap) => patch({ treemapGap })}/></label>
        {hierarchical && <label>Промежуток между категориями, px<NumberInput min="0" max="24" value={config.treemapGroupGap ?? 5} onValueChange={(treemapGroupGap) => patch({ treemapGroupGap })}/></label>}
        {(config.treemapGroupOrder?.length || Object.keys(config.treemapLeafOrder ?? {}).length > 0) && <button type="button" className="reset-element" onClick={() => patch({ treemapGroupOrder: undefined, treemapLeafOrder: undefined })}>Вернуть порядок по значениям</button>}
        <small>Перетащите категорию или блок на холсте, чтобы изменить порядок. Перетаскивание в свободную область внизу справа перемещает элемент в конец.</small>
      </div>
    </details>
    <details className="settings-group treemap-labels-settings">
      <summary>Подписи</summary>
      <div>
        {hierarchical ? <>
          <details className="settings-group treemap-label-level" name="treemap-label-level">
            <summary>Категории</summary>
            <div>
              <SettingsCheckbox isSelected={config.treemapShowGroupLabels ?? true} onChange={(treemapShowGroupLabels) => patch({ treemapShowGroupLabels, ...(!treemapShowGroupLabels ? { treemapShowGroupValues: false } : {}) })}>Показывать название категории</SettingsCheckbox>
              <SettingsCheckbox isSelected={config.treemapShowGroupValues ?? config.showValues} onChange={(treemapShowGroupValues) => patch({ treemapShowGroupValues })}>Показывать итог категории</SettingsCheckbox>
              <label>Положение подписи<select value={config.treemapGroupLabelPosition ?? 'top-left'} onChange={(event) => patch({ treemapGroupLabelPosition: event.target.value as NonNullable<ChartConfig['treemapGroupLabelPosition']> })}>{positions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              <TextStyleEditor label="Текст общих категорий" value={config.treemapGroupText ?? config.valueText} customFonts={config.customFonts} onChange={(treemapGroupText) => patch({ treemapGroupText })}/>
            </div>
          </details>
          <details className="settings-group treemap-label-level" name="treemap-label-level">
            <summary>Блоки</summary>
            <div>{leafLabels}</div>
          </details>
        </> : leafLabels}
        <SettingsCheckbox isSelected={config.valueLabelAutoContrast ?? true} onChange={(valueLabelAutoContrast) => patch({ valueLabelAutoContrast })}>Автоматический контраст текста</SettingsCheckbox>
        <small>Длинные русские слова переносятся по слогам.</small>
      </div>
    </details>
  </>
}
