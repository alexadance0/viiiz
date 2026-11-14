import type { ReactNode } from 'react'
import { chartPalettes } from '../core/colorPalettes'

type Palette = typeof chartPalettes[number]

export function PalettePresets({ selected, colors, onSelect, children }: {
  selected?: string
  colors(palette: Palette): readonly string[]
  onSelect(palette: Palette): void
  children?: ReactNode
}) {
  return <div className="palette-presets" role="group" aria-label="Палитра">
    {chartPalettes.map((palette) => <button type="button" key={palette.id} className={selected === palette.id ? 'active' : ''} aria-pressed={selected === palette.id} onClick={() => onSelect(palette)}>
      <span aria-hidden="true">{colors(palette).map((color, index) => <i style={{ background: color }} key={index}/>)}</span><b>{palette.label}</b>
    </button>)}
    {children}
  </div>
}
