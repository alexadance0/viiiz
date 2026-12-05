import { StrokeStylePicker } from './StrokeStylePicker'
import { SourceFieldOptions } from './SourceMeasureList'
import { PercentControl } from './PercentControl'
import type { ChartConfig, DataTable } from '../core/types'
import { sourceFieldLabel } from '../core/dataSources'
import { dateValue } from '../core/chartScale'
import { NumberInput, OptionalNumberInput } from './NumberInput'
import { ColorControl, DateControl } from './PickerControls'
import { SettingsCheckbox } from './SettingsCheckbox'
import './ScatterSettings.css'

interface Props {
  config: ChartConfig
  table: DataTable
  onChange(config: ChartConfig): void
}

const quadrantNames = ['Сверху слева', 'Сверху справа', 'Снизу справа', 'Снизу слева']
const defaultQuadrantColors = ['#dfeee8', '#e7eef8', '#f8e5e3', '#f2eadb'] as const
const defaultQuadrantLabels = ['', '', '', ''] as const


export function ScatterColorField({ config, columns, table, onChange }: Props & { columns: string[] }) {
  const yFields = config.yFields.length ? config.yFields : [config.yField]
  const categoryColumns = columns.filter((column) => column !== config.xField && !yFields.includes(column) && column !== config.scatterSizeField)
  const colorField = config.scatterColorField
  const numericScale = config.colorEncoding?.mode === 'bins'
  const setColorField = (scatterColorField?: string) => onChange({
    ...config, scatterColorField, colorEncoding: undefined, ...(scatterColorField && !colorField ? { showLegend: true } : {}),
  })
  return <>
    <label>Способ окраски<select value={numericScale ? 'bins' : colorField ? 'categories' : ''} onChange={(event) => {
      if (event.target.value === 'bins') {
        onChange({ ...config, colorEncoding: { mode: 'bins', numericScale: { mode: 'linear', count: 4 } }, showLegend: true })
        return
      }
      const field = event.target.value === 'categories'
        ? colorField ?? categoryColumns.find((column) => !table.rows.some((row) => typeof row[column] === 'number')) ?? categoryColumns[0]
        : undefined
      setColorField(field)
    }}>
      <option value="">По рядам</option>
      <option value="categories" disabled={!categoryColumns.length}>По категориям</option>
      <option value="bins">Числовая шкала</option>
    </select></label>
    {!numericScale && colorField && <label>Категория цвета<select value={colorField} onChange={(event) => setColorField(event.target.value)}>
      {!categoryColumns.includes(colorField) && <option value={colorField} disabled>{sourceFieldLabel(table, colorField)}</option>}
      <SourceFieldOptions table={table} columns={categoryColumns}/>
    </select></label>}
  </>
}

export function ScatterSeriesDefaults({ config, patch }: { config: ChartConfig; patch(values: Partial<ChartConfig>): void }) {
  return <details className="settings-group scatter-series-defaults">
    <summary>Для всех рядов</summary>
    <div>
      <SettingsCheckbox isSelected={config.scatterHollow ?? false} onChange={(scatterHollow) => patch({ scatterHollow })}>Без заливки по умолчанию</SettingsCheckbox>
      {config.kind === 'connected-scatter' && <fieldset><legend>Соединения</legend>
        <label>Толщина соединений, px<NumberInput min="0.5" max="12" step="0.5" value={config.scatterConnectionWidth ?? 2} onValueChange={(scatterConnectionWidth) => patch({ scatterConnectionWidth })}/></label>
        <StrokeStylePicker label="Тип соединений" value={config.scatterConnectionType ?? 'solid'} onChange={(scatterConnectionType) => patch({ scatterConnectionType })}/>
        <PercentControl label="Непрозрачность соединений, %" min={0} max={100} value={Math.round((config.scatterConnectionOpacity ?? .8) * 1000) / 10} onValueChange={(value) => patch({ scatterConnectionOpacity: value / 100 })}/>
      </fieldset>}
    </div>
  </details>
}

export function ScatterSettings({ config, table, series, onChange }: Props & { series: Array<{ name: string; color: string }> }) {
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const patchSeries = (name: string, values: Partial<ChartConfig['seriesStyles'][string]>) => patch({ seriesStyles: { ...config.seriesStyles, [name]: { ...config.seriesStyles[name], ...values } } })
  const yFields = config.yFields.length ? config.yFields : [config.yField]
  const dateAxis = table.rows.some((row) => {
    const x = row[config.xField]
    return x instanceof Date && !Number.isNaN(x.getTime()) && yFields.some((field) => typeof row[field] === 'number' && Number.isFinite(row[field]))
  })
  const referenceDate = new Date(config.scatterXReference ?? NaN)
  const dateInputValue = Number.isFinite(referenceDate.getTime())
    ? [String(referenceDate.getFullYear()).padStart(4, '0'), String(referenceDate.getMonth() + 1).padStart(2, '0'), String(referenceDate.getDate()).padStart(2, '0')].join('-')
    : ''
  const quadrantColors = config.scatterQuadrantColors ?? defaultQuadrantColors
  const quadrantLabels = config.scatterQuadrantLabels ?? defaultQuadrantLabels
  const quadrantsReady = Number.isFinite(config.scatterXReference) && Number.isFinite(config.scatterYReference)
  return <>
    {config.kind === 'bubble' && <details className="settings-group bubble-size-settings">
      <summary>Размер пузырьков</summary>
      <div>
        {config.scatterSizeField && <small className="settings-note">Размер по колонке «{sourceFieldLabel(table, config.scatterSizeField)}».</small>}
        <div className="settings-pair"><label>Минимум, px<NumberInput min="2" max="80" value={config.scatterSizeMin ?? 6} onValueChange={(value) => patch({ scatterSizeMin: value })}/></label><label>Максимум, px<NumberInput min="4" max="120" value={config.scatterSizeMax ?? 42} onValueChange={(value) => patch({ scatterSizeMax: value })}/></label></div>
      </div>
    </details>}
    {config.kind === 'connected-scatter' && <details className="settings-group scatter-layout-settings">
      <summary>Компоновка</summary>
      <div>
        <small className="settings-note">{config.scatterOrderField ? `Порядок по колонке «${sourceFieldLabel(table, config.scatterOrderField)}».` : 'Порядок по строкам таблицы.'}</small>
        <small className="settings-note">Даты и числа сортируются по значению, текст — по названию. Равные значения сохраняют порядок строк. Точки без значения порядка остаются несоединёнными.</small>
        <SettingsCheckbox isSelected={config.missingMode === 'connect'} onChange={(connect) => patch({ missingMode: connect ? 'connect' : 'gap' })}>Соединять через пропуски</SettingsCheckbox>
      </div>
    </details>}
    <details className="settings-group scatter-comparison-settings">
      <summary>Линии сравнения и квадранты</summary>
      <div>
        <section className="scatter-comparison-group">
          <div className="settings-pair">
            <div className="scatter-reference-field">
              <span className="scatter-reference-label"><i aria-hidden="true"/>Вертикальная</span>
              {dateAxis
                ? <DateControl label="Дата вертикальной линии" value={dateInputValue} placeholder="Без линии" onChange={(value) => patch({ scatterXReference: dateValue(value) ?? null })}/>
                : <OptionalNumberInput aria-label="Значение X" value={config.scatterXReference} placeholder="Без линии" onValueChange={(scatterXReference) => patch({ scatterXReference })}/>}
            </div>
            <label>
              <span className="scatter-reference-label"><i className="horizontal" aria-hidden="true"/>Горизонтальная</span>
              <OptionalNumberInput aria-label="Значение Y" value={config.scatterYReference} placeholder="Без линии" onValueChange={(scatterYReference) => patch({ scatterYReference })}/>
            </label>
          </div>
          <StrokeStylePicker label="Тип линий сравнения" value={config.scatterReferenceType ?? 'dashed'} onChange={(scatterReferenceType) => patch({ scatterReferenceType })}/>
          <div className="stroke-style-row">
            <label>Толщина, px<NumberInput min="0.5" max="8" step="0.5" value={config.scatterReferenceWidth ?? 1.5} onValueChange={(value) => patch({ scatterReferenceWidth: value })}/></label>
            <label>Цвет<ColorControl value={config.scatterReferenceColor ?? '#8a8791'} onChange={(scatterReferenceColor) => patch({ scatterReferenceColor })}/></label>
          </div>
        </section>

        <section className="scatter-comparison-group">
          <h4>Квадранты</h4>
          <div className="settings-field-stack">
            <SettingsCheckbox isSelected={quadrantsReady && (config.scatterQuadrants ?? false)} isDisabled={!quadrantsReady} onChange={(scatterQuadrants) => patch({ scatterQuadrants })}>Подсветить квадранты</SettingsCheckbox>
            {!quadrantsReady && <small>Задайте обе линии сравнения, чтобы разделить график на четыре части.</small>}
          </div>
          {quadrantsReady && config.scatterQuadrants && <div className="scatter-quadrant-grid" role="group" aria-label="Цвета и подписи квадрантов">
            {[0, 1, 3, 2].map((index) => <div className="scatter-quadrant" key={index}>
              <div className="scatter-quadrant-heading">
                <span>{quadrantNames[index]}</span>
                <ColorControl compact title={`Цвет квадранта · ${quadrantNames[index]}`} value={quadrantColors[index]} onChange={(next) => {
                  const colors = [...quadrantColors] as [string, string, string, string]
                  colors[index] = next
                  patch({ scatterQuadrantColors: colors })
                }}/>
              </div>
              <input aria-label={`Подпись квадранта · ${quadrantNames[index]}`} value={quadrantLabels[index]} placeholder="Подпись" onChange={(event) => {
                const labels = [...quadrantLabels] as [string, string, string, string]
                labels[index] = event.target.value
                patch({ scatterQuadrantLabels: labels })
              }}/>
            </div>)}
          </div>}
        </section>

        {!dateAxis && <section className="scatter-comparison-group">
          <h4>Диагональ равенства</h4>
          <SettingsCheckbox isSelected={config.scatterDiagonal ?? false} onChange={(scatterDiagonal) => patch({ scatterDiagonal })}>Показать диагональ</SettingsCheckbox>
          {config.scatterDiagonal && <div className="settings-pair">
            <label>Цвет диагонали<ColorControl value={config.scatterDiagonalColor ?? '#8a8791'} onChange={(scatterDiagonalColor) => patch({ scatterDiagonalColor })}/></label>
            <StrokeStylePicker label="Тип диагонали" value={config.scatterDiagonalType ?? 'dashed'} onChange={(scatterDiagonalType) => patch({ scatterDiagonalType })}/>
          </div>}
        </section>}
      </div>
    </details>
    <details className="settings-group scatter-trend-settings">
      <summary>Линия тренда</summary>
      <div>
        {config.yAxisScaleType === 'log' && <small>Тренд рассчитан по логарифму значений.</small>}
        <SettingsCheckbox isSelected={config.scatterTrendline ?? false} onChange={(scatterTrendline) => patch({ scatterTrendline })}>Показать линию тренда</SettingsCheckbox>
        {config.scatterTrendline && <>
          <StrokeStylePicker label="Тип линии тренда" value={config.scatterTrendType ?? 'dashed'} onChange={(scatterTrendType) => patch({ scatterTrendType })}/>
          <div className="stroke-style-row">
            <label>Толщина, px<NumberInput min="0.5" max="8" step="0.5" value={config.scatterTrendWidth ?? 2} onValueChange={(value) => patch({ scatterTrendWidth: value })}/></label>
            {config.scatterTrendColor !== undefined && <label>Общий цвет трендов<ColorControl title="Общий цвет трендов" value={config.scatterTrendColor} onChange={(scatterTrendColor) => patch({ scatterTrendColor })}/></label>}
          </div>
          <SettingsCheckbox isSelected={config.scatterTrendColor !== undefined} onChange={(enabled) => patch({ scatterTrendColor: enabled ? series[0]?.color ?? config.color : undefined })}>Единый цвет линий тренда</SettingsCheckbox>
          <SettingsCheckbox isSelected={config.scatterTrendBand ?? false} onChange={(scatterTrendBand) => patch({ scatterTrendBand })}>Доверительная полоса 95%</SettingsCheckbox>
          {config.scatterTrendBand && <PercentControl label="Непрозрачность полосы, %" min={2} max={100} value={Math.round((config.scatterTrendBandOpacity ?? .12) * 1000) / 10} onValueChange={(value) => patch({ scatterTrendBandOpacity: value / 100 })}/>}
        </>}
        {(series.length > 1 || series.some(({ name }) => config.seriesStyles[name]?.scatterTrendColor !== undefined || config.seriesStyles[name]?.scatterTrendline !== undefined)) && <div className="scatter-series-trends">
          <small>Индивидуальный цвет тренда имеет приоритет и применяется к линии и полосе.</small>
          {series.map(({ name, color }) => {
            const style = config.seriesStyles[name] ?? {}
            const enabled = style.scatterTrendline ?? config.scatterTrendline ?? false
            const title = <strong><i style={{ background: color }}/>{name}</strong>
            const fields = <div className="scatter-series-trend-fields">
              <SettingsCheckbox isSelected={enabled} onChange={(scatterTrendline) => patchSeries(name, { scatterTrendline })}>Тренд ряда</SettingsCheckbox>
              {enabled && <>
                <SettingsCheckbox isSelected={style.scatterTrendBand ?? config.scatterTrendBand ?? false} onChange={(scatterTrendBand) => patchSeries(name, { scatterTrendBand })}>Доверительная полоса</SettingsCheckbox>
                <div className="settings-pair">
                  <label>Цвет тренда<ColorControl value={style.scatterTrendColor ?? config.scatterTrendColor ?? color} onChange={(scatterTrendColor) => patchSeries(name, { scatterTrendColor })}/></label>
                  <StrokeStylePicker label="Тип линии тренда ряда" value={style.scatterTrendType ?? config.scatterTrendType ?? 'dashed'} onChange={(scatterTrendType) => patchSeries(name, { scatterTrendType })}/>
                </div>
                {style.scatterTrendColor !== undefined && <button type="button" className="reset-element" onClick={() => patchSeries(name, { scatterTrendColor: undefined })}>Сбросить цвет тренда ряда</button>}
              </>}
            </div>
            return <details key={name} className="settings-group scatter-series-trend"><summary>{title}</summary>{fields}</details>
          })}
        </div>}
      </div>
    </details>
  </>
}
