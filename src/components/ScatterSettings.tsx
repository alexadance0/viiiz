import { PercentControl } from './PercentControl'
import type { ChartConfig } from '../core/types'
import type { DataTable } from '../core/types'
import { dateValue } from '../core/chartScale'
import { getSeriesColor } from '../core/seriesColor'
import { NumberInput, OptionalNumberInput } from './NumberInput'
import { ColorControl } from './PickerControls'
import { SettingsCheckbox } from './SettingsCheckbox'
import './ScatterSettings.css'
import { useState } from 'react'
import { MarkerSettings } from './MarkerSettings'

interface Props {
  config: ChartConfig
  columns: string[]
  numericColumns: string[]
  table: DataTable
  onChange(config: ChartConfig): void
}

const quadrantNames = ['Сверху слева', 'Сверху справа', 'Снизу справа', 'Снизу слева']
const defaultQuadrantColors = ['#dfeee8', '#e7eef8', '#f8e5e3', '#f2eadb'] as const
const defaultQuadrantLabels = ['', '', '', ''] as const

const lineTypes = <><option value="solid">Сплошная</option><option value="dashed">Пунктирная</option><option value="dotted">Точечная</option></>

export function ScatterSettings({ config, columns, numericColumns, table, onChange }: Props) {
  const [requestedSeries, setRequestedSeries] = useState('')
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const patchSeries = (name: string, values: Partial<ChartConfig['seriesStyles'][string]>) => patch({ seriesStyles: { ...config.seriesStyles, [name]: { ...config.seriesStyles[name], ...values } } })
  const yFields = config.yFields.length ? config.yFields : [config.yField]
  const validRows = table.rows.filter((row) => {
    const x = row[config.xField]
    return ((typeof x === 'number' && Number.isFinite(x)) || (x instanceof Date && !Number.isNaN(x.getTime()))) && yFields.some((field) => typeof row[field] === 'number' && Number.isFinite(row[field] as number))
  })
  const colorGroups = config.scatterColorField ? [...new Set(validRows.map((row) => String(row[config.scatterColorField!] ?? 'Без категории')))] : ['']
  const dateAxis = validRows.some((row) => row[config.xField] instanceof Date)
  const referenceDate = new Date(config.scatterXReference ?? NaN)
  const dateInputValue = Number.isFinite(referenceDate.getTime())
    ? [String(referenceDate.getFullYear()).padStart(4, '0'), String(referenceDate.getMonth() + 1).padStart(2, '0'), String(referenceDate.getDate()).padStart(2, '0')].join('-')
    : ''
  const quadrantColors = config.scatterQuadrantColors ?? defaultQuadrantColors
  const quadrantLabels = config.scatterQuadrantLabels ?? defaultQuadrantLabels
  const quadrantsReady = Number.isFinite(config.scatterXReference) && Number.isFinite(config.scatterYReference)
  const categoryColumns = columns.filter((column) => column !== config.xField && !yFields.includes(column) && column !== config.scatterSizeField)
  const scatterSeries = yFields.flatMap((field, fieldIndex) => colorGroups.map((group, groupIndex) => ({
    name: config.scatterColorField ? (yFields.length === 1 ? group : `${field} · ${group}`) : field,
    colorKey: config.scatterColorField ? group : field,
    colorIndex: config.scatterColorField ? groupIndex : fieldIndex,
  })))
  const target = scatterSeries.find((series) => series.name === requestedSeries) ?? scatterSeries[0] ?? { name: config.yField, colorKey: config.yField, colorIndex: 0 }
  const style = config.seriesStyles[target.name] ?? {}
  const color = style.color ?? getSeriesColor(config, target.colorKey, target.colorIndex)
  return <>
    <details className="settings-group scatter-settings" open>
      <summary>Точки</summary>
      <div>
        {scatterSeries.length > 1 && <label>Ряд<select value={target.name} onChange={(event) => setRequestedSeries(event.target.value)}>{scatterSeries.map((series) => <option key={series.name}>{series.name}</option>)}</select></label>}
        {config.kind === 'bubble' ? <>
          <label>Размер по данным<select value={config.scatterSizeField ?? ''} onChange={(event) => patch({ scatterSizeField: event.target.value })}><option value="">Выберите показатель…</option>{numericColumns.filter((column) => column !== config.xField && !config.yFields.includes(column)).map((column) => <option key={column}>{column}</option>)}</select></label>
          <div className="settings-pair"><label>Минимум, px<NumberInput min="2" max="80" value={config.scatterSizeMin ?? 6} onValueChange={(value) => patch({ scatterSizeMin: value })}/></label><label>Максимум, px<NumberInput min="4" max="120" value={config.scatterSizeMax ?? 42} onValueChange={(value) => patch({ scatterSizeMax: value })}/></label></div>
        </> : null}
        <label>Категория цвета<select value={config.scatterColorField ?? ''} onChange={(event) => { const scatterColorField = event.target.value || undefined; patch({ scatterColorField, ...(scatterColorField ? { showLegend: true } : {}) }) }}><option value="">Один цвет / ряды</option>{categoryColumns.map((column) => <option key={column}>{column}</option>)}</select></label>
        <MarkerSettings alwaysVisible showSize={config.kind !== 'bubble'} value={{ markerBorderWidth: config.scatterBorderWidth ?? 1, fillOpacity: config.scatterOpacity ?? .78, ...style, ...(config.scatterHollow && !style.markerFill ? { markerFill: 'transparent' } : {}) }} lineColor={color} defaultSize={config.scatterPointSize ?? 10} onChange={(values) => patchSeries(target.name, values)}/>
        <SettingsCheckbox isSelected={config.scatterHollow ?? false} onChange={(scatterHollow) => patch({ scatterHollow })}>Без заливки по умолчанию</SettingsCheckbox>
      </div>
    </details>
    {config.kind === 'connected-scatter' && <details className="settings-group scatter-connection-settings">
      <summary>Соединение точек</summary>
      <div>
        <label>Порядок точек<select value={config.scatterOrderField ?? ''} onChange={(event) => patch({ scatterOrderField: event.target.value || undefined })}><option value="">Как строки в таблице</option>{columns.map((column) => <option key={column}>{column}</option>)}</select></label>
        <label>Направление порядка<select value={config.scatterOrderDirection ?? 'asc'} onChange={(event) => patch({ scatterOrderDirection: event.target.value as ChartConfig['scatterOrderDirection'] })}><option value="asc">По возрастанию</option><option value="desc">По убыванию</option></select></label>
        <label>Толщина соединений, px<NumberInput min="0.5" max="12" step="0.5" value={config.scatterConnectionWidth ?? 2} onValueChange={(scatterConnectionWidth) => patch({ scatterConnectionWidth })}/></label>
        <label>Тип соединений<select value={config.scatterConnectionType ?? 'solid'} onChange={(event) => patch({ scatterConnectionType: event.target.value as ChartConfig['scatterConnectionType'] })}><option value="solid">Сплошная</option><option value="dashed">Пунктирная</option><option value="dotted">Точечная</option></select></label>
        <PercentControl label="Непрозрачность соединений, %" min={0} max={100} value={Math.round((config.scatterConnectionOpacity ?? .8) * 1000) / 10} onValueChange={(value) => patch({ scatterConnectionOpacity: value / 100 })}/>
        <SettingsCheckbox isSelected={config.missingMode === 'connect'} onChange={(connect) => patch({ missingMode: connect ? 'connect' : 'gap' })}>Соединять через пропуски</SettingsCheckbox>
        <small className="settings-note">Даты и числа сортируются по значению, текст — по названию. Равные значения сохраняют порядок строк. Точки без значения порядка остаются несоединёнными.</small>
      </div>
    </details>}
    <details className="settings-group scatter-comparison-settings">
      <summary>Линии сравнения и квадранты</summary>
      <div>
        <section className="scatter-comparison-group">
          <div className="settings-pair">
            <label>
              <span className="scatter-reference-label"><i aria-hidden="true"/>Вертикальная</span>
              {dateAxis
                ? <input type="date" aria-label="Дата вертикальной линии" value={dateInputValue} onChange={(event) => patch({ scatterXReference: dateValue(event.target.value) ?? null })}/>
                : <OptionalNumberInput aria-label="Значение X" value={config.scatterXReference} placeholder="Без линии" onValueChange={(scatterXReference) => patch({ scatterXReference })}/>}
            </label>
            <label>
              <span className="scatter-reference-label"><i className="horizontal" aria-hidden="true"/>Горизонтальная</span>
              <OptionalNumberInput aria-label="Значение Y" value={config.scatterYReference} placeholder="Без линии" onValueChange={(scatterYReference) => patch({ scatterYReference })}/>
            </label>
          </div>
          <div className="settings-pair">
            <label>Цвет<ColorControl value={config.scatterReferenceColor ?? '#8a8791'} onChange={(scatterReferenceColor) => patch({ scatterReferenceColor })}/></label>
            <label>Тип<select value={config.scatterReferenceType ?? 'dashed'} onChange={(event) => patch({ scatterReferenceType: event.target.value as ChartConfig['scatterReferenceType'] })}>{lineTypes}</select></label>
            <label>Толщина, px<NumberInput min="0.5" max="8" step="0.5" value={config.scatterReferenceWidth ?? 1.5} onValueChange={(value) => patch({ scatterReferenceWidth: value })}/></label>
          </div>
        </section>

        <section className="scatter-comparison-group">
          <h4>Квадранты</h4>
          <SettingsCheckbox isSelected={quadrantsReady && (config.scatterQuadrants ?? false)} isDisabled={!quadrantsReady} onChange={(scatterQuadrants) => patch({ scatterQuadrants })}>Подсветить квадранты</SettingsCheckbox>
          {!quadrantsReady && <p className="scatter-settings__intro">Задайте обе линии сравнения, чтобы разделить график на четыре части.</p>}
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
            <label>Тип<select value={config.scatterDiagonalType ?? 'dashed'} onChange={(event) => patch({ scatterDiagonalType: event.target.value as ChartConfig['scatterDiagonalType'] })}>{lineTypes}</select></label>
          </div>}
        </section>}
      </div>
    </details>
    <details className="settings-group scatter-trend-settings">
      <summary>Линия тренда</summary>
      <div>
        {config.yAxisScaleType === 'log' && <small>Тренд рассчитан по логарифму значений.</small>}
        <SettingsCheckbox isSelected={config.scatterTrendline ?? false} onChange={(scatterTrendline) => patch({ scatterTrendline })}>Показать линию тренда</SettingsCheckbox>
        {config.scatterTrendline && <><div className="settings-pair"><label>Цвет<ColorControl value={config.scatterTrendColor ?? '#77727f'} onChange={(scatterTrendColor) => patch({ scatterTrendColor })}/></label><label>Тип<select value={config.scatterTrendType ?? 'dashed'} onChange={(event) => patch({ scatterTrendType: event.target.value as ChartConfig['scatterTrendType'] })}>{lineTypes}</select></label></div><label>Толщина, px<NumberInput min="0.5" max="8" step="0.5" value={config.scatterTrendWidth ?? 2} onValueChange={(value) => patch({ scatterTrendWidth: value })}/></label><SettingsCheckbox isSelected={config.scatterTrendBand ?? false} onChange={(scatterTrendBand) => patch({ scatterTrendBand })}>Доверительная полоса 95%</SettingsCheckbox>{config.scatterTrendBand && <PercentControl label="Непрозрачность полосы, %" min={2} max={100} value={Math.round((config.scatterTrendBandOpacity ?? .12) * 1000) / 10} onValueChange={(value) => patch({ scatterTrendBandOpacity: value / 100 })}/>}</>}
        {scatterSeries.length > 1 && <div className="scatter-series-trends">
          <small>Заливка полосы берёт цвет ряда. Индивидуальный цвет тренда применяется к линии и полосе.</small>
          {scatterSeries.map(({ name, colorKey, colorIndex }) => {
            const style = config.seriesStyles[name] ?? {}
            const color = style.color ?? config.seriesStyles[colorKey]?.color ?? getSeriesColor(config, colorKey, colorIndex)
            const enabled = style.scatterTrendline ?? config.scatterTrendline ?? false
            return <div key={name} className="scatter-series-trend">
              <strong><i style={{ background: color }}/>{name}</strong>
              <SettingsCheckbox isSelected={enabled} onChange={(scatterTrendline) => patchSeries(name, { scatterTrendline })}>Тренд ряда</SettingsCheckbox>
              {enabled && <>
                <SettingsCheckbox isSelected={style.scatterTrendBand ?? config.scatterTrendBand ?? false} onChange={(scatterTrendBand) => patchSeries(name, { scatterTrendBand })}>Доверительная полоса</SettingsCheckbox>
                <div className="settings-pair">
                  <label>Цвет тренда<ColorControl value={style.scatterTrendColor ?? style.color ?? config.scatterTrendColor ?? color} onChange={(scatterTrendColor) => patchSeries(name, { scatterTrendColor })}/></label>
                  <label>Тип<select value={style.scatterTrendType ?? config.scatterTrendType ?? 'dashed'} onChange={(event) => patchSeries(name, { scatterTrendType: event.target.value as ChartConfig['scatterTrendType'] })}>{lineTypes}</select></label>
                </div>
              </>}
            </div>
          })}
        </div>}
      </div>
    </details>
  </>
}
