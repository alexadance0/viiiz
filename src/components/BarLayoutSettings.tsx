import type { ChartConfig } from '../core/types'
import { NumberInput } from './NumberInput'

export function BarLayoutSettings({ config, names, xKind, onChange }: { config: ChartConfig; names: string[]; xKind: 'date' | 'number' | 'other'; onChange(config: ChartConfig): void }) {
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  return <details className="settings-group bar-settings"><summary>{config.kind === 'dual-axis' ? 'Компоновка всех столбцов' : 'Компоновка столбцов'}</summary><div>
    {xKind === 'other' && <><label>Сортировка категорий<select value={config.barCategorySort ?? 'none'} onChange={(event) => patch({ barCategorySort: event.target.value as ChartConfig['barCategorySort'] })}><option value="none">Как в данных</option><option value="value-desc">По значению: от большего</option><option value="value-asc">По значению: от меньшего</option><option value="name-asc">По названию: А → Я</option><option value="name-desc">По названию: Я → А</option></select></label>{names.length > 1 && (config.barCategorySort === 'value-asc' || config.barCategorySort === 'value-desc') && <label>Основа сортировки<select value={config.barCategorySortSeries ?? ''} onChange={(event) => patch({ barCategorySortSeries: event.target.value })}><option value="">{config.kind === 'dual-axis' ? 'Сумма рядов столбцов' : 'Сумма всех рядов'}</option>{names.map((name) => <option key={name}>{name}</option>)}</select></label>}</>}
    <label title="Общая ширина всех столбцов внутри одной категории">Ширина группы, %<NumberInput min="10" max="100" step="1" value={config.barWidth ?? 68} onValueChange={(barWidth) => patch({ barWidth })}/></label>
    <label title="Отрицательные значения сближают ряды, положительные добавляют расстояние между ними">Расстояние между рядами, %<NumberInput min="-90" max="100" value={config.barSeriesGap ?? 30} onValueChange={(barSeriesGap) => patch({ barSeriesGap })}/></label>
    <label>Скругление углов, px<NumberInput min="0" max="80" value={config.barBorderRadius ?? 0} onValueChange={(barBorderRadius) => patch({ barBorderRadius })}/></label>
    <small className="bar-selection-hint">Заливка, рамка и индивидуальная ширина доступны при выборе ряда или столбца на холсте.</small>
    <button type="button" className="reset-element" onClick={() => patch({ barWidth: 68, barSeriesGap: 30, barBorderRadius: 0, barCategorySort: 'none', barCategorySortSeries: '' })}>Сбросить компоновку</button>
  </div></details>
}
