import { SourceFieldOptions } from './SourceMeasureList'
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { ChartConfig, ChartPlugin, DataTable, NumericColorScale } from '../core/types'
import { autoColorBoundary, categoryColorValue, colorCategories, colorRowGroups, createColorEncoding, defaultColorThresholds, defaultLineColorThresholds, defaultNumericColorThresholds, intervalTransitionField, MAX_COLOR_INTERVALS, updateColorThresholds } from '../core/colorEncoding'
import { isMapChart, mapPresetForKind, matchMapRows } from '../features/chart-types/map/catalog'
import { ColorControl, normalizeRecentColor } from './PickerControls'
import { SettingsCheckbox } from './SettingsCheckbox'
import { TextStyleEditor } from './TextStyleEditor'
import { ColorScaleSizeFields } from './HeatmapSettings'
import { OptionalNumberInput } from './NumberInput'
import { numericColorDomain, numericColorSettings } from '../core/numericColorScale'
import './ColorEncodingSettings.css'

const boundaryText = (value: number) => String(value).replace('.', ',')

function IntervalBoundary({ index, value, lower, upper, automaticValue, onChange }: {
  index: number
  value: number
  lower?: number
  upper?: number
  automaticValue(): number
  onChange(value: number): void
}) {
  const [draft, setDraft] = useState(boundaryText(value))
  const [error, setError] = useState('')
  const errorId = useId()
  useEffect(() => { setDraft(boundaryText(value)); setError('') }, [value])

  const commit = () => {
    const text = draft.trim()
    const next = text ? Number(text.replace(',', '.')) : automaticValue()
    if (!Number.isFinite(next)) { setError('Введите число.'); return }
    if ((lower !== undefined && next <= lower) || (upper !== undefined && next >= upper)) {
      setError('Границы должны идти по возрастанию.')
      return
    }
    setError('')
    setDraft(boundaryText(next))
    if (next !== value) onChange(next)
  }

  return <>
    <input className="color-bin-field" aria-label={`Граница после интервала ${index + 1}`} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} inputMode="decimal" value={draft} onChange={(event) => { setDraft(event.target.value); setError('') }} onBlur={commit} onKeyDown={(event) => {
      if (event.key === 'Enter') { event.preventDefault(); commit() }
      if (event.key === 'Escape' && (error || draft !== boundaryText(value))) {
        event.stopPropagation()
        setDraft(boundaryText(value)); setError('')
      }
    }}/>
    {error && <span id={errorId} className="color-bin-error" role="alert">{error}</span>}
  </>
}

export function ColorEncodingSettings({ table, config, plugin, onChange, palette, target = 'map' }: {
  table: DataTable
  config: ChartConfig
  plugin: ChartPlugin
  onChange(config: ChartConfig): void
  palette: ReactNode
  target?: keyof typeof intervalTransitionField
}) {
  const line = target === 'line'
  const map = isMapChart(config.kind), encoding = config.colorEncoding
  const patch = (values: Partial<NonNullable<ChartConfig['colorEncoding']>>) => encoding && onChange({ ...config, colorEncoding: { ...encoding, ...values } })
  const categories = useMemo(() => encoding?.mode === 'categories' ? colorCategories(table, config) : [], [table, config, encoding])
  const patchCategories = (visible: typeof categories) => {
    const values = new Set(visible.map((entry) => entry.value))
    const hidden = encoding?.categories?.filter((entry) => !values.has(entry.value)) ?? []
    patch({ categories: [...visible, ...hidden] })
  }
  const scaleSettings = numericColorSettings(config)
  const scale: NumericColorScale = scaleSettings ?? { mode: 'linear' }
  const guides = useMemo(() => {
    if (!encoding || encoding.mode === 'single') return []
    const settings = map && encoding.showMissingInLegend === false ? { ...config, colorEncoding: { ...encoding, showMissingInLegend: true } } : config
    return plugin.validate(table, settings).ok ? plugin.compile(table, settings).guides : []
  }, [table, config, encoding, plugin, map])
  const guide = guides.find((item) => item.kind === 'color-scale')
  const domain = scaleSettings && guide ? numericColorDomain({ mode: scale.mode, min: guide.minimum, max: guide.maximum }, []) : undefined
  const model = createColorEncoding(table, config, target, domain)
  const patchScale = (values: Partial<NumericColorScale>) => patch({ numericScale: { ...scale, count: model.bins.length, ...values }, mapScale: undefined })
  const hasMissing = guides.some((item) => item.kind === 'color-scale' ? Boolean(item.missing) :
    item.kind === 'categorical-legend' && item.items.some((entry) => entry.id === 'color:missing'))
  const useNumericScale = map || Boolean(scaleSettings)
  const nextScale = (count: number) => ({ numericScale: { ...scale, count, legacy: undefined }, mapScale: undefined })
  const defaultThresholds = (field: string | undefined, count: number) => {
    if (useNumericScale) {
      const next = field === encoding?.field && domain ? domain : (() => {
        const nextConfig: ChartConfig = { ...config, colorEncoding: { ...encoding, mode: 'bins', field, ...nextScale(count) } }
        if (!plugin.validate(table, nextConfig).ok) return undefined
        const nextGuide = plugin.compile(table, nextConfig).guides.find((item) => item.kind === 'color-scale')
        return nextGuide && numericColorDomain({ mode: scale.mode, min: nextGuide.minimum, max: nextGuide.maximum }, [])
      })()
      if (next) return defaultNumericColorThresholds(next, count)
    }
    return line ? defaultLineColorThresholds(table, config, field, count) : defaultColorThresholds(table, field ?? config.yField, count)
  }
  const numericColumns = table.columns.filter((column) => table.rows.some((row) => typeof row[column] === 'number' && Number.isFinite(row[column])))
  const conflicts = useMemo(() => {
    if (encoding?.mode !== 'categories') return 0
    let groups = [...colorRowGroups(table, config).values()]
    if (map) {
      const byRegion = new Map<string, DataTable['rows']>()
      for (const { region, row } of matchMapRows(table, config.xField, mapPresetForKind(config.kind)).matched) { const rows = byRegion.get(region!.id) ?? []; rows.push(row); byRegion.set(region!.id, rows) }
      groups = [...byRegion.values()]
    }
    return groups.filter((rows) => new Set(rows.map((row) => categoryColorValue(row[encoding.field ?? '']))).size > 1).length
  }, [table, config, encoding, map])
  const move = (index: number, direction: number) => {
    const next = [...categories], target = index + direction
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    patchCategories(next)
  }
  if (!encoding || encoding.mode === 'single') return null
  const transitionKey = intervalTransitionField[target]

  return <>
      <label>{encoding.mode === 'categories' ? 'Категория цвета' : 'Показатель для цвета'}<select value={encoding.field ?? ''} onChange={(event) => {
        const field = event.target.value || undefined
        const intervalSettings = encoding.mode === 'bins'
          ? { ...updateColorThresholds(encoding, model.thresholds, defaultThresholds(field, model.bins.length)),
            ...(useNumericScale && { thresholds: undefined, ...nextScale(model.bins.length) }) }
          : {}
        const next: ChartConfig = { ...config, colorEncoding: { ...encoding, field, categories: undefined, ...intervalSettings } }
        if (encoding.mode === 'categories') next.colorEncoding!.categories = colorCategories(table, next)
        onChange(next)
      }}><option value="">{encoding.mode === 'categories' ? 'Выберите столбец' : line ? 'Значение линии' : 'Значение элемента'}</option><SourceFieldOptions table={table} columns={encoding.mode === 'categories' ? table.columns : numericColumns}/></select></label>
      {palette}
      {encoding.mode === 'categories' ? <>
        <p className="settings-note">Цвет задаёт категорию; числовой показатель остаётся значением элемента. Порядок ниже задаёт порядок легенды.</p>
        {conflicts > 0 && <p className="color-encoding-warning" role="alert">У {conflicts} объектов разные категории в объединяемых строках. Они отмечены как «Несколько категорий». Исправьте категории в таблице.</p>}
        <div className="color-category-list">{categories.map((entry, index) => <div className="color-category-row" key={entry.value}>
          <ColorControl compact title={`Цвет категории ${entry.value}`} value={entry.color} swatches={config.palette} onChange={(color) => {
            if (normalizeRecentColor(color) === normalizeRecentColor(entry.color)) return
            patchCategories(categories.map((item) => item.value === entry.value ? { ...item, color, customColor: true } : item))
          }}/>
          <label><span>{entry.value}</span><input aria-label={`Подпись категории ${entry.value}`} value={entry.label ?? entry.value} onChange={(event) => patchCategories(categories.map((item) => item.value === entry.value ? { ...item, label: event.target.value } : item))}/></label>
          <button type="button" disabled={!index} aria-label={`Поднять категорию ${entry.value}`} onClick={() => move(index, -1)}><ArrowUp size={14}/></button><button type="button" disabled={index === categories.length - 1} aria-label={`Опустить категорию ${entry.value}`} onClick={() => move(index, 1)}><ArrowDown size={14}/></button>
        </div>)}</div>
      </> : <>
        <label>Переход цвета<select value={encoding[transitionKey] ?? (line ? 'smooth' : 'hard')} onChange={(event) =>
          patch({ [transitionKey]: event.target.value === 'hard' ? 'hard' : 'smooth' })
        }><option value="smooth">Плавный</option><option value="hard">Резкий</option></select></label>
        <label>Тип шкалы<select value={scale.mode} onChange={(event) => {
          const mode = event.target.value as NumericColorScale['mode']
          patchScale({ mode, legacy: undefined, ...(mode === 'log' && {
            min: scale.min != null && scale.min > 0 ? scale.min : null,
            max: scale.max != null && scale.max > 0 ? scale.max : null,
          }) })
        }}><option value="linear">Линейная</option><option value="log">Логарифмическая</option><option value="symlog">Симметричная логарифмическая</option></select></label>
        <div className="fred-grid">
          <label>Минимум шкалы<OptionalNumberInput step="any" min={scale.mode === 'log' ? Number.MIN_VALUE : undefined} value={scale.min} onValueChange={(min) => patchScale({ min })}/></label>
          <label>Максимум шкалы<OptionalNumberInput step="any" min={scale.mode === 'log' ? Number.MIN_VALUE : undefined} value={scale.max} onValueChange={(max) => patchScale({ max })}/></label>
        </div>
        {scale.mode === 'log' && <p className="settings-note">Ноль и отрицательные значения получают цвет нижней границы.</p>}
        <label>Число интервалов<input key={model.bins.length} type="number" min={2} max={MAX_COLOR_INTERVALS} step={1}
          defaultValue={model.bins.length} onBlur={({ currentTarget }) => {
            const count = currentTarget.valueAsNumber
            if (!Number.isInteger(count) || count < 2 || count > MAX_COLOR_INTERVALS) {
              currentTarget.value = String(model.bins.length)
            } else if (count !== model.bins.length) {
              patch({ ...updateColorThresholds(encoding, model.thresholds, defaultThresholds(encoding.field, count)),
                ...(useNumericScale && { thresholds: undefined, ...nextScale(count) }) })
            }
          }} onKeyDown={(event) => {
            if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
            if (event.key === 'Escape' && event.currentTarget.value !== String(model.bins.length)) {
              event.stopPropagation()
              event.currentTarget.value = String(model.bins.length)
              event.currentTarget.blur()
            }
          }}/></label>
        <div className="color-interval-list" role="group" aria-label="Интервалы" key={model.bins.length}>
          <div className="color-bin-header" aria-hidden="true"><span>Диапазон</span><span>Подпись на шкале</span></div>
          {model.bins.map((bin, index) => {
            const lower = model.thresholds[index - 1], upper = model.thresholds[index]
            return <div className="color-bin-row" key={bin.id}>
              <ColorControl compact title={`Цвет интервала ${index + 1}`} value={bin.color} swatches={config.palette} onChange={(color) => {
                if (normalizeRecentColor(color) === normalizeRecentColor(bin.color)) return
                const colors = Array.from({ length: Math.max(model.bins.length, encoding.binColors?.length ?? 0) }, (_, position) => encoding.binColors?.[position] ?? '')
                colors[index] = color
                patch({ ...(!useNumericScale && { thresholds: model.thresholds }), binColors: colors })
              }}/>
              <div className="color-bin-range">
                <span>{lower === undefined ? 'Меньше' : upper === undefined ? `${boundaryText(lower)} и выше` : `От ${boundaryText(lower)} до`}</span>
                {upper !== undefined && <IntervalBoundary index={index} value={upper} lower={lower} upper={model.thresholds[index + 1]} automaticValue={() => autoColorBoundary(model.thresholds, defaultThresholds(encoding.field, model.bins.length), index)} onChange={(boundary) => {
                  const thresholds = [...model.thresholds]
                  thresholds[index] = boundary
                  patch({ ...updateColorThresholds(encoding, model.thresholds, thresholds),
                    ...(useNumericScale && nextScale(model.bins.length)) })
                }}/>}
              </div>
              <input className="color-bin-field color-bin-label" aria-label={`Подпись интервала ${index + 1}`} value={encoding.binLabels?.[index] ?? ''} placeholder={bin.label} onChange={(event) => {
                const labels = Array.from({ length: Math.max(model.bins.length, encoding.binLabels?.length ?? 0) }, (_, position) => encoding.binLabels?.[position] ?? '')
                labels[index] = event.target.value
                patch({ ...(!useNumericScale && { thresholds: model.thresholds }), binLabels: labels })
              }}/>
            </div>
          })}
        </div>
      </>}
      <SettingsCheckbox isSelected={config.showLegend} onChange={(showLegend) => onChange({ ...config, showLegend })}>{encoding.mode === 'bins' ? 'Показывать цветовую шкалу' : 'Показывать легенду окраски'}</SettingsCheckbox>
      {config.showLegend && <label>{encoding.mode === 'bins' ? 'Положение цветовой шкалы' : 'Положение легенды окраски'}<select value={config.legendPosition ?? 'top'} onChange={(event) => onChange({ ...config, legendPosition: event.target.value as ChartConfig['legendPosition'] })}><option value="top">Сверху</option><option value="bottom">Снизу</option><option value="left">Слева</option><option value="right">Справа</option></select></label>}
      {config.showLegend && encoding.mode === 'bins' && <ColorScaleSizeFields config={config} patch={(values) => onChange({ ...config, ...values })}/>}
      {config.showLegend && <TextStyleEditor label={encoding.mode === 'bins' ? 'Текст цветовой шкалы' : 'Текст легенды окраски'} value={config.legendText} customFonts={config.customFonts} onChange={(legendText) => onChange({ ...config, legendText })}/>}
      {hasMissing && <>
        {map && <SettingsCheckbox isSelected={encoding.showMissingInLegend !== false} onChange={(showMissingInLegend) => patch({ showMissingInLegend })}>Показывать отсутствующие данные в легенде</SettingsCheckbox>}
        <label>Цвет отсутствующих данных<ColorControl title="Цвет отсутствующих данных" value={encoding.missingColor ?? '#e8e7eb'} swatches={config.palette} onChange={(missingColor) => patch({ missingColor })}/></label>
        <label>Подпись отсутствующих данных<input value={encoding.missingLabel ?? 'Нет данных'} onChange={(event) => patch({ missingLabel: event.target.value })}/></label>
        {(target === 'bar' || target === 'map') && <label>Оформление отсутствующих данных<select value={encoding.missingPattern ?? 'none'} onChange={(event) => patch({ missingPattern: event.target.value as 'none' | 'diagonal' })}><option value="none">Сплошная заливка</option><option value="diagonal">Диагональная штриховка</option></select></label>}
      </>}
  </>
}

export function ColorEncodingMode({ table, config, onChange, target = 'map' }: { table: DataTable; config: ChartConfig; onChange(config: ChartConfig): void; target?: keyof typeof intervalTransitionField }) {
  const map = target === 'map', encoding = config.colorEncoding
  const changeMode = (value: '' | 'categories' | 'bins') => {
    if (!value) {
      onChange({ ...config, colorEncoding: undefined })
      return
    }
    const field = value === 'categories'
      ? table.columns.find((column) => column !== config.xField && !table.rows.some((row) => typeof row[column] === 'number' && Number.isFinite(row[column])))
        ?? table.columns.find((column) => column !== config.xField) ?? config.xField
      : undefined
    const next: ChartConfig = {
      ...config, showLegend: true, showDirectLabels: false,
      ...(map && value === 'bins' && !encoding && { legendPosition: config.heatmapScalePosition ?? 'right' }),
      colorEncoding: {
        mode: value, field, missingPattern: 'diagonal', missingLabel: 'Нет данных', showMissingInLegend: encoding?.showMissingInLegend,
        missingColor: config.heatmapMissingColor ?? '#e8e7eb',
        ...(value === 'bins' && { numericScale: { mode: 'linear', count: 4 }, ...(map && { mapTransition: 'smooth' }) }),
      },
    }
    if (value === 'categories') next.colorEncoding!.categories = colorCategories(table, next)
    onChange(next)
  }
  return <label>Способ окраски<select value={encoding?.mode === 'single' ? 'single' : encoding?.mode ?? ''} onChange={(event) => {
    const value = event.target.value
    if (value === '' || value === 'categories' || value === 'bins') changeMode(value)
  }}>
    {encoding?.mode === 'single' && <option value="single" hidden disabled>Выберите способ окраски</option>}
    {!map && <option value="">По рядам</option>}
    {(target === 'map' || target === 'bar') && <option value="categories">По категориям</option>}
    <option value="bins">Числовая шкала</option>
  </select></label>
}
