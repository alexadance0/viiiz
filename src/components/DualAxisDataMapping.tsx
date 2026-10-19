import { useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowRightLeft } from 'lucide-react'
import type { ChartConfig, DataTable, DualAxisGroup, DualAxisSide } from '../core/types'
import { prepareVisibleChartData } from '../core/chartScale'
import { getSeriesColor } from '../core/seriesColor'
import { dualAxisSettings, dualAxisSide, swapDualAxes } from '../features/chart-types/dual-axis/config'
import { SettingsCheckbox } from './SettingsCheckbox'
import { ChartTypeIcon } from '../features/editor/ui/ChartTypeIcon'
import './DualAxisSettings.css'

type Props = { table: DataTable; numericColumns: string[]; config: ChartConfig; onChange(config: ChartConfig): void }
const types = [['line', 'Линии'], ['bar', 'Столбцы'], ['area', 'Области']] as const
export function DualAxisDataMapping({ table, numericColumns, config, onChange }: Props) {
  const settings = dualAxisSettings(config)
  const names = config.seriesField ? prepareVisibleChartData(table, { ...config, valueMode: 'absolute' }).series.map((series) => series.name).filter(Boolean) : config.yFields
  const fields = numericColumns.filter((field) => field !== config.xField)
  const [message, setMessage] = useState('')
  const updateGroup = (side: DualAxisSide, values: Partial<DualAxisGroup>) => {
    const other = side === 'left' ? 'right' : 'left'
    const changeOther = values.type && values.type !== 'line' && settings[other].type !== 'line'
    setMessage(changeOther ? `${other === 'left' ? 'Левая' : 'Правая'} шкала переключена на линии: хотя бы одна сторона должна показывать линии.` : '')
    onChange({ ...config, dualAxis: { ...settings, [side]: { ...settings[side], ...values }, ...(changeOther ? { [other]: { ...settings[other], type: 'line' } } : {}) } })
  }
  const move = (name: string, side: DualAxisSide) => onChange({ ...config, seriesStyles: { ...config.seriesStyles, [name]: { ...config.seriesStyles[name], dualAxisSide: side } } })
  const toggleField = (field: string, side: DualAxisSide, selected: boolean) => {
    if (config.yFields.includes(field) && dualAxisSide(config, field, names) !== side) return
    const yFields = selected ? [...new Set([...config.yFields, field])] : config.yFields.filter((name) => name !== field)
    // Freeze existing assignments before removing the first field changes the default side.
    const seriesStyles = { ...config.seriesStyles, ...Object.fromEntries(config.yFields.map((name) => [name, { ...config.seriesStyles[name], dualAxisSide: dualAxisSide(config, name, names) }])) }
    if (selected) seriesStyles[field] = { ...seriesStyles[field], dualAxisSide: side }
    onChange({ ...config, yFields, yField: yFields[0] ?? '', seriesStyles })
  }
  return <div className="dual-axis-mapping">
    {config.seriesField && <label className="dual-axis-data-option">Показатель<select value={config.yFields[0] ?? config.yField} onChange={(event) => onChange({ ...config, yField: event.target.value, yFields: [event.target.value] })}>{numericColumns.filter((field) => field !== config.xField).map((field) => <option key={field}>{field}</option>)}</select></label>}
    {(['left', 'right'] as const).map((side) => {
      const group = settings[side], assigned = names.filter((name) => dualAxisSide(config, name, names) === side)
      const other = side === 'left' ? 'right' : 'left'
      return <section className="dual-axis-data-group" key={side} aria-label={side === 'left' ? 'Левая шкала' : 'Правая шкала'}>
        <header><strong>{side === 'left' ? 'Левая шкала' : 'Правая шкала'}</strong><span>{assigned.length} {assigned.length === 1 ? 'ряд' : assigned.length < 5 ? 'ряда' : 'рядов'}</span></header>
        <div className="dual-axis-type-picker" role="group" aria-label={`Тип графика ${side === 'left' ? 'левой' : 'правой'} шкалы`}>
          {types.map(([type, label]) => <button type="button" key={type} aria-pressed={group.type === type} onClick={() => updateGroup(side, { type })}><ChartTypeIcon kind={type}/><span>{label}</span></button>)}
        </div>
        {config.seriesField ? <div className="dual-axis-data-rows">
          {assigned.map((name) => <div className="dual-axis-data-row" key={name}><span><i style={{ background: getSeriesColor(config, name, names.indexOf(name)) }}/>{name}</span><button type="button" aria-label={`Перенести ${name} на ${other === 'left' ? 'левую' : 'правую'} шкалу`} title={`На ${other === 'left' ? 'левую' : 'правую'} шкалу`} onClick={() => move(name, other)}>{side === 'left' ? <ArrowRight size={15}/> : <ArrowLeft size={15}/>}</button></div>)}
          {!assigned.length && <p className="dual-axis-empty">Перенесите ряд с другой шкалы.</p>}
        </div> : <div className="chart-data-field" role="group" aria-label={`Показатели ${side === 'left' ? 'левой' : 'правой'} шкалы`}>
          <span className="chart-data-field-label">Показатели</span>
          <div className="y-field-list">{fields.map((field) => {
            const selected = config.yFields.includes(field)
            const disabled = selected && dualAxisSide(config, field, names) !== side
            return <SettingsCheckbox className="chart-data-checkbox" key={field} isSelected={selected && !disabled} isDisabled={disabled} onChange={(checked) => toggleField(field, side, checked)}>{field}</SettingsCheckbox>
          })}</div>
          {fields.length === 0 && <p className="dual-axis-empty">Нет числовых показателей для выбора.</p>}
          {fields.some((field) => config.yFields.includes(field) && dualAxisSide(config, field, names) !== side) && <p className="dual-axis-mapping-hint">Недоступные показатели выбраны для другой шкалы.</p>}
        </div>}
        {group.type !== 'line' && assigned.length > 1 && <label className="dual-axis-data-option">Компоновка<select value={group.stacking} onChange={(event) => updateGroup(side, { stacking: event.target.value as DualAxisGroup['stacking'] })}><option value="none">{group.type === 'bar' ? 'Рядом' : 'Без накопления'}</option><option value="stacked">С накоплением</option><option value="normalized">До 100%</option></select></label>}
        {group.type === 'line' && <><label className="dual-axis-data-option">Соединение точек<select value={group.interpolation} onChange={(event) => updateGroup(side, { interpolation: event.target.value as DualAxisGroup['interpolation'] })}><option value="linear">Прямые линии</option><option value="spline">Сглаженные линии</option><option value="step">Ступени</option></select></label>{group.interpolation === 'step' && <label className="dual-axis-data-option">Переход между значениями<select value={group.stepPosition ?? config.stepPosition ?? 'end'} onChange={(event) => updateGroup(side, { stepPosition: event.target.value as 'start' | 'end' })}><option value="end">После значения</option><option value="start">До значения</option></select></label>}</>}
      </section>
    })}
    <button type="button" className="dual-axis-swap" onClick={() => onChange(swapDualAxes(config, names))}><ArrowRightLeft size={15}/>Поменять шкалы местами</button>
    <p className="dual-axis-mapping-status" role="status" aria-live="polite">{message}</p>
  </div>
}
