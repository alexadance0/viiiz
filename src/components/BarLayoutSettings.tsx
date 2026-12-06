import type { ReactNode } from 'react'
import type { ChartConfig } from '../core/types'
import { isHorizontalBarChart, isMarimekkoChart, isStackedBarChart } from '../core/chartKinds'
import { barSeriesGap } from '../core/chartLabels'
import { isNativeBarKind } from '../features/chart-types/bar/compiler'
import { dualAxisSettings } from '../features/chart-types/dual-axis/config'
import { BarAppearanceFields } from './BarAppearanceSettings'
import { NumberInput } from './NumberInput'
import { SettingLabel } from './SettingHelp'

export function BarLayoutSettings({ config, names, xKind, onChange, children }: { config: ChartConfig; names: string[]; xKind: 'date' | 'number' | 'other'; onChange(config: ChartConfig): void; children?: ReactNode }) {
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const butterfly = config.kind === 'butterfly'
  const marimekko = isMarimekkoChart(config.kind)
  const dualAxis = config.kind === 'dual-axis' ? dualAxisSettings(config) : undefined
  const dualAxisBars = dualAxis?.left.type === 'bar' ? dualAxis.left : dualAxis?.right.type === 'bar' ? dualAxis.right : undefined
  const sortable = isNativeBarKind(config.kind) || !!dualAxisBars
  const grouped = sortable && names.length > 1 && (dualAxisBars ? dualAxisBars.stacking === 'none' : !isStackedBarChart(config.kind))
  const horizontal = isHorizontalBarChart(config.kind) || config.barOrientation === 'horizontal'
  const widthLabel = grouped ? 'Ширина группы, %' : horizontal ? 'Толщина полос, %' : 'Ширина столбцов, %'
  const sideWidths = { butterflyLeftBarWidth: undefined, butterflyRightBarWidth: undefined }
  const differentSideWidths = butterfly && (config.butterflyLeftBarWidth != null || config.butterflyRightBarWidth != null)

  return <details className="settings-group bar-settings"><summary>Для всех столбцов</summary><div>
    {!marimekko && <fieldset><legend>Размеры столбцов</legend>
      <label><SettingLabel clip="bar-width" text={grouped ? 'Доля места, отведённого категории, которую занимает группа столбцов.' : 'Доля места, отведённого категории, которую занимает столбец.'}>{widthLabel}</SettingLabel><NumberInput aria-label={widthLabel} min={10} max={100} step={1} value={config.barWidth ?? 68} onValueChange={(barWidth) => patch({ barWidth, ...(butterfly && sideWidths) })}/></label>
      {differentSideWidths && <button type="button" className="reset-element" onClick={() => patch(sideWidths)}>Применить общую толщину к обеим сторонам</button>}
      {grouped && <label><SettingLabel clip="bar-gap" text="Меняет расстояние между соседними столбцами в одной категории. При 0% столбцы соприкасаются.">Промежуток внутри группы, %</SettingLabel><NumberInput aria-label="Промежуток внутри группы, %" min={0} max={100} value={barSeriesGap(config.barSeriesGap)} onValueChange={(value) => patch({ barSeriesGap: value })}/></label>}
      <label><SettingLabel clip="bar-radius" text="Увеличивает радиус скругления углов столбцов. При нуле углы прямые.">Скругление углов, px</SettingLabel><NumberInput aria-label="Скругление углов, px" min={0} max={80} value={config.barBorderRadius ?? 0} onValueChange={(barBorderRadius) => patch({ barBorderRadius })}/></label>
    </fieldset>}
    <fieldset><legend>Заливка и рамка</legend><BarAppearanceFields config={config} patch={patch}/></fieldset>
    {sortable && xKind === 'other' && <fieldset><legend>Порядок категорий</legend>
      <label><SettingLabel clip="bar-sort" text="Переставляет категории по значениям или по названию. В режиме «Как в данных» сохраняется порядок из таблицы.">Сортировка категорий</SettingLabel><select aria-label="Сортировка категорий" value={config.barCategorySort ?? 'none'} onChange={(event) => patch({ barCategorySort: event.target.value as ChartConfig['barCategorySort'] })}><option value="none">Как в данных</option><option value="value-desc">По значению: от большего</option><option value="value-asc">По значению: от меньшего</option><option value="name-asc">По названию: А → Я</option><option value="name-desc">По названию: Я → А</option></select></label>
      {names.length > 1 && (config.barCategorySort === 'value-desc' || config.barCategorySort === 'value-asc') && <label><SettingLabel clip="bar-sort-basis" text="Сортируйте по сумме всех рядов или по значениям одного выбранного ряда.">Основа сортировки</SettingLabel><select aria-label="Основа сортировки" value={config.barCategorySortSeries ?? ''} onChange={(event) => patch({ barCategorySortSeries: event.target.value })}><option value="">{dualAxisBars ? 'Сумма рядов столбцов' : 'Сумма всех рядов'}</option>{names.map((name) => <option key={name}>{name}</option>)}</select></label>}
    </fieldset>}
    {children}
    <button type="button" className="reset-element" onClick={() => patch({
      barFillOpacity: 1, barBorderColor: undefined, barBorderWidth: 0,
      ...(!marimekko && { barWidth: 68, barBorderRadius: 0 }),
      ...(grouped && { barSeriesGap: 30 }),
      ...(sortable && xKind === 'other' && { barCategorySort: 'none', barCategorySortSeries: '' }),
      ...(butterfly && sideWidths),
    })}>Сбросить настройки столбцов</button>
  </div></details>
}
