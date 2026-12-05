import type { ChartConfig } from '../../../core/types'
import { formatYAxisNumber } from '../../../core/numberFormat'

export const escapeTooltipText = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)

type TooltipEntry = { seriesName?: string; value?: unknown; dataIndex?: number; data?: { displayValue?: string; displayCategory?: string; displayColor?: string; streamBand?: boolean; colorLabel?: string; directLegendLabel?: boolean; selectionTarget?: string } }
type TooltipRow = { name?: string; label: string; value: string; color?: string; detail?: string; group?: string }

function tooltipRows(rows: TooltipRow[]) {
  return rows.map((row) => {
    const color = row.color && (/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(row.color) || /^(rgb|hsl)a?\([\d\s.,%/+-]+\)$/i.test(row.color) || /^[a-z]+$/i.test(row.color) ? row.color : '#202027')
    const muted = /^[-−+]?0([,.]0+)?$/.test(row.value)
    const marker = color ? `<i class="chart-tooltip-swatch" style="background-color:${escapeTooltipText(color)}"></i>` : ''
    const series = row.name == null ? '' : ` data-series="${escapeTooltipText(row.name)}"`
    return `<tr class="chart-tooltip-row${muted ? ' is-muted' : ''}"${series}><td><span class="chart-tooltip-name">${marker}<span>${escapeTooltipText(row.label)}${row.detail ? `<small>${escapeTooltipText(row.detail)}</small>` : ''}</span></span></td><td class="chart-tooltip-value">${escapeTooltipText(row.value)}</td></tr>`
  }).join('')
}

export function tooltipTable(title: string, rows: TooltipRow[], unit = '', tableLabel = 'Значения рядов', groups?: string[]) {
  if (!rows.length) return ''
  const body = groups?.length ? [...groups, undefined].map((group) => {
    const members = rows.filter((row) => row.group === group)
    if (!members.length) return ''
    const heading = group ? `<tr class="chart-tooltip-group"><th scope="rowgroup" colspan="2">${escapeTooltipText(group)}</th></tr>` : ''
    return `<tbody>${heading}${tooltipRows(members)}</tbody>`
  }).join('') : `<tbody>${tooltipRows(rows)}</tbody>`
  return `<div class="chart-tooltip-content" role="tooltip"><div class="chart-tooltip-header"><strong>${escapeTooltipText(title)}</strong>${unit ? `<span class="chart-tooltip-unit">${escapeTooltipText(unit)}</span>` : ''}</div><table class="chart-tooltip-table" aria-label="${escapeTooltipText(tableLabel)}">${body}</table></div>`
}

export function seriesTooltip(input: unknown, config: ChartConfig, series: Array<{ name: string; color: string; group?: string; formatConfig?: ChartConfig }>, category: (index: number) => string) {
  const entries = (Array.isArray(input) ? input : [input]) as TooltipEntry[]
  const visible = entries.filter((entry) => entry?.seriesName && !entry.seriesName.startsWith('__') && !entry.data?.streamBand && !entry.data?.directLegendLabel && entry.data?.selectionTarget !== 'guide')
  if (!visible.length) return ''
  const rows = visible.map((entry) => {
    const name = entry.seriesName!
    const raw = Array.isArray(entry.value) ? entry.value.at(-1) : entry.value
    const source = series.find((item) => item.name === name)
    const value = entry.data?.displayValue ?? (typeof raw === 'number' && Number.isFinite(raw) ? formatYAxisNumber(raw, source?.formatConfig ?? config) : '—')
    const color = entry.data?.displayColor ?? source?.color ?? '#202027'
    return { name, label: config.seriesStyles[name]?.legendLabel?.trim() || name, value, color, detail: entry.data?.colorLabel, group: source?.group }
  })
  const suffix = config.numberSuffix ?? ''
  const unit = suffix && rows.some((row) => row.value.endsWith(suffix)) ? suffix.trim() : ''
  const title = visible[0].data?.displayCategory ?? category(visible[0].dataIndex ?? 0)
  const groups = [...new Set(series.flatMap((item) => item.group ? [item.group] : []))]
  return tooltipTable(title, rows.map((row) => ({ ...row, value: unit && row.value.endsWith(suffix) ? row.value.slice(0, -suffix.length).trim() : row.value })), unit, undefined, groups)
}

export function activeTooltipHtml(html: string, name: string | null) {
  if (!name) return html
  const attribute = `data-series="${escapeTooltipText(name)}"`
  return html.replaceAll(attribute, `${attribute} data-active="true"`)
}

export function updateActiveTooltip(name: string | null) {
  document.querySelectorAll<HTMLElement>('.chart-tooltip-row').forEach((row) => { row.dataset.active = String(row.dataset.series === name) })
}

export function styleChartTooltip(option: Record<string, unknown>) {
  if (!option.tooltip || typeof option.tooltip !== 'object') return
  option.tooltip = { ...option.tooltip,
    renderMode: 'html', appendTo: () => document.body, className: 'chart-tooltip', confine: true, enterable: false,
    backgroundColor: '#ffffff', borderColor: '#d4d4d4', borderWidth: 1, padding: 0,
    textStyle: { fontFamily: 'Wix Madefor Text, sans-serif', fontSize: 10.5, color: '#202027' },
    transitionDuration: 0, hideDelay: 120,
    extraCssText: 'border-radius:0;box-shadow:0 3px 8px rgba(32,32,39,.12);max-width:min(300px,calc(100vw - 24px));white-space:normal',
  }
}
