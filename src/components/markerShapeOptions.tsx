import type { ChartConfig, MarkerShape } from '../core/types'
import type { IconRadioOption } from './IconRadioGroup'

const circle = { label: 'Круг', icon: <circle cx="18" cy="12" r="6" fill="currentColor"/> }
const square = { label: 'Квадрат', icon: <rect x="12" y="6" width="12" height="12" fill="currentColor"/> }
const rounded = { label: 'Скруглённый квадрат', icon: <rect x="12" y="6" width="12" height="12" rx="3" fill="currentColor"/> }
const triangle = { label: 'Треугольник', icon: <path d="M18 5L25 18H11Z" fill="currentColor"/> }
const diamond = { label: 'Ромб', icon: <path d="M18 4L26 12L18 20L10 12Z" fill="currentColor"/> }
const line = { label: 'Линия', icon: <path d="M9 12H27" stroke="currentColor" strokeWidth="2"/> }

export const markerShapeOptions: IconRadioOption<MarkerShape>[] = [
  { value: 'circle', ...circle }, { value: 'rect', ...square }, { value: 'roundRect', ...rounded },
  { value: 'triangle', ...triangle }, { value: 'diamond', ...diamond },
]

export const legendMarkerOptions: IconRadioOption<NonNullable<ChartConfig['legendMarker']>>[] = [
  { value: 'auto', label: 'Авто — по типу графика', text: 'Авто' },
  { value: 'circle', ...circle }, { value: 'square', ...square }, { value: 'line', ...line },
  { value: 'diamond', ...diamond }, { value: 'triangle', ...triangle },
]
