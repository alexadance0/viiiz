import type { ChartConfig, ChartSeriesStyle } from '../core/types'
import { seriesColorSource, seriesPalette } from '../core/seriesColor'
import { activeLineColorDistribution } from '../core/lineSeriesColors'
import { ColorControl } from './PickerControls'
import { Check } from 'lucide-react'

const automaticPaletteLabel = 'Автоматически из палитры'

export function seriesColorSourceLabel(config: ChartConfig, name: string) {
  const style = config.seriesStyles[name]
  const source = seriesColorSource(style)
  if (source === 'custom') return 'Свой цвет'
  if (source === 'automatic') return style?.linkedPaletteColor && !activeLineColorDistribution(config) ? `${automaticPaletteLabel} композиции` : automaticPaletteLabel
  const index = style.paletteColorIndex!
  const position = `${index + 1}-й цвет палитры`
  return index < seriesPalette(config).length ? position : `${position} · образец недоступен`
}

export function SeriesColorSettings({ config, name, color, onChange }: {
  config: ChartConfig
  name: string
  color: string
  onChange(values: Partial<ChartSeriesStyle>): void
}) {
  const style = config.seriesStyles[name]
  const source = seriesColorSource(style)
  const palette = seriesPalette(config)
  const index = style?.paletteColorIndex
  return <>
    <label>
      Источник цвета
      <select data-series-color-source value={source} aria-description={source === 'automatic' ? `Текущий цвет ряда: ${color}` : undefined} onChange={(event) => {
        const next = event.target.value
        onChange({
          color: next === 'custom' ? color : undefined,
          linkedPaletteColor: undefined,
          paletteColorIndex: next === 'palette' ? Math.max(0, palette.findIndex((sample) => sample.toLowerCase() === color.toLowerCase())) : undefined,
        })
      }}>
        <option value="automatic">{automaticPaletteLabel}</option>
        <option value="palette">Закрепить позицию в палитре</option>
        <option value="custom">Свой цвет</option>
      </select>
    </label>
    {source === 'palette' && <fieldset className="series-palette-picker">
      <legend>Образец палитры</legend>
      <div className="series-palette-samples">
        {palette.map((sample, position) => <button type="button" key={position}
          aria-label={`${position + 1}-й цвет палитры`} aria-pressed={index === position}
          title={`${position + 1}-й цвет палитры · ${sample}`} onClick={() => onChange({ paletteColorIndex: position })}>
          <span className="series-palette-fill" style={{ backgroundColor: sample }}/>
          {index === position && <span className="series-palette-check"><Check size={12} aria-hidden="true"/></span>}
        </button>)}
      </div>
      {index != null && index >= palette.length && <small className="settings-note">{index + 1}-й цвет сейчас недоступен. Применяется автоматический цвет.</small>}
    </fieldset>}
    {source === 'custom' && <label>Цвет ряда<ColorControl title="Свой цвет ряда" value={style?.color ?? color} swatches={palette} onChange={(color) => onChange({ color })}/></label>}
  </>
}
