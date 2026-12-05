import { IconRadioGroup } from './IconRadioGroup'
import type { ChartConfig } from '../core/types'
import './StrokeStylePicker.css'

type StrokeStyle = ChartConfig['axisLineType']

const styles = [
  { value: 'solid', label: 'Сплошная' },
  { value: 'dashed', label: 'Пунктирная', dash: '6 4' },
  { value: 'dotted', label: 'Точечная', dash: '0 4' },
] as const

const options = styles.map((style) => ({
  value: style.value,
  label: style.label,
  icon: <path d="M8 22L28 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap={style.value === 'dotted' ? 'round' : 'butt'} strokeDasharray={'dash' in style ? style.dash : undefined}/>,
}))

export function StrokeStylePicker({ label, value, onChange }: {
  label: string
  value: StrokeStyle
  onChange(value: StrokeStyle): void
}) {
  return <IconRadioGroup label={label} value={value} options={options} onChange={onChange}/>
}
