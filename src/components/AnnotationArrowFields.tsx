import type { ChartDecoration } from '../core/types'
import { IconRadioGroup } from './IconRadioGroup'

const placements = [
  { value: 'none', label: 'Без наконечника' },
  { value: 'start', label: 'В начале' },
  { value: 'end', label: 'В конце' },
  { value: 'both', label: 'С двух сторон' },
] as const

const heads = [
  { value: 'filled', label: 'Стрелка', icon: <path d="M23 7L31 12L23 17Z" fill="currentColor"/> },
  { value: 'open', label: 'Открытая стрелка', icon: <path d="M24 7L31 12L24 17" fill="none" stroke="currentColor" strokeWidth="1.7"/> },
  { value: 'circle', label: 'Точка', icon: <circle cx="30" cy="12" r="3.5" fill="currentColor"/> },
  { value: 'bar', label: 'Засечка', icon: <path d="M30 6V18" stroke="currentColor" strokeWidth="1.7"/> },
] as const

type Placement = NonNullable<ChartDecoration['arrowPlacement']>
type Head = NonNullable<ChartDecoration['arrowHead']>

function arrowSample(placement: Placement, head: Head) {
  const icon = heads.find((option) => option.value === head)?.icon ?? heads[0].icon
  return <>
    <path d="M6 12H30" stroke="currentColor" strokeWidth="1.7"/>
    {(placement === 'start' || placement === 'both') && <g transform="translate(36 0) scale(-1 1)">{icon}</g>}
    {(placement === 'end' || placement === 'both') && icon}
  </>
}

export function AnnotationArrowFields({ decoration, onChange }: {
  decoration: ChartDecoration
  onChange(decoration: ChartDecoration): void
}) {
  const placement = decoration.arrowPlacement ?? (decoration.endArrow || decoration.type === 'arrow' ? 'end' : 'none')
  const head = decoration.arrowHead ?? 'filled'
  return <>
    <IconRadioGroup label="Наконечники" value={placement} options={placements.map((option) => ({ ...option, icon: arrowSample(option.value, head) }))}
      onChange={(arrowPlacement) => onChange({ ...decoration, arrowPlacement, endArrow: arrowPlacement !== 'none' })}/>
    {placement !== 'none' && <IconRadioGroup label="Вид наконечника" value={head}
      options={heads.map((option) => ({ ...option, icon: arrowSample('end', option.value) }))}
      onChange={(arrowHead) => onChange({ ...decoration, arrowHead })}/>}
  </>
}
