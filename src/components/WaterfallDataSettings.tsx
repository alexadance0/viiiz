import { SourceFieldOptions } from './SourceMeasureList'
import type { ChartConfig, DataTable } from '../core/types'
import { SettingsCheckbox } from './SettingsCheckbox'

interface Props { config: ChartConfig; onChange(values: Partial<ChartConfig>): void }

export function WaterfallDataSettings({ config, onChange }: Props) {
  return <>
    <label>Значения в данных<select value={config.waterfallInput ?? 'changes'} onChange={(event) => onChange({ waterfallInput: event.target.value as ChartConfig['waterfallInput'] })}><option value="changes">Изменения каждого шага</option><option value="totals">Накопленные итоги</option></select></label>
    <SettingsCheckbox isSelected={config.waterfallFocusChanges ?? false} onChange={(waterfallFocusChanges) => onChange({ waterfallFocusChanges })}>Акцент на изменениях</SettingsCheckbox>
    {config.waterfallFocusChanges && <><small>Автоматическая шкала приближается к изменениям. Первый столбец и итоги остаются видимыми.</small><label>Начало и итоги<select value={config.waterfallTotalStyle === 'bar' ? 'bar' : 'faded'} onChange={(event) => onChange({ waterfallTotalStyle: event.target.value as ChartConfig['waterfallTotalStyle'] })}><option value="faded">Затухающие столбцы</option><option value="bar">Столбцы</option></select></label></>}
  </>
}

export function WaterfallTotalFields({ config, table, onChange }: Props & { table?: DataTable }) {
  return <>
    <SettingsCheckbox isSelected={config.waterfallShowTotal ?? true} onChange={(waterfallShowTotal) => onChange({ waterfallShowTotal })}>Показывать итоговый столбец</SettingsCheckbox>
    {(config.waterfallShowTotal ?? true) && <label>Подпись итога<input value={config.waterfallTotalLabel ?? 'Итого'} onChange={(event) => onChange({ waterfallTotalLabel: event.target.value })}/></label>}
    <SettingsCheckbox isSelected={config.waterfallSubtotals ?? false} onChange={(waterfallSubtotals) => onChange({ waterfallSubtotals })}>Промежуточные итоги по группам</SettingsCheckbox>
    {config.waterfallSubtotals && <><label>Группы шагов<select value={config.waterfallGroupField ?? ''} onChange={(event) => onChange({ waterfallGroupField: event.target.value || undefined })}><option value="">Выберите столбец</option>{table && <SourceFieldOptions table={table} columns={table.columns.filter((column) => column !== config.xField && column !== config.yField && !config.yFields.includes(column))}/>}</select></label><small>Итог вставляется после каждой последовательной группы шагов.</small></>}
  </>
}
