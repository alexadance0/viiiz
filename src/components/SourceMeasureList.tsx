import { useState, type ReactNode } from 'react'
import { Database, SlidersHorizontal } from 'lucide-react'
import { isMapChart } from '../features/chart-types/map/catalog'
import { isDistributionChart, isScatterChart, supportsIrregularPointConnections } from '../core/chartKinds'
import { metricMapping, setSourcePeriod, supportsMetricPeriods, sourceAlignment, sourceGroups, sourceMapping, sourceRoot, usedSources, type SourceGroup } from '../core/dataSources'
import type { ChartConfig, DataTable, SourceMapping } from '../core/types'
import { SettingsCheckbox } from './SettingsCheckbox'
import './SourceMeasureList.css'

const periodDuplicates = new WeakMap<DataTable, Map<string, boolean>>()
export function SourceName({ name }: { name: string }) {
  const [title, ...details] = name.split(' · ')
  return <span className="source-name">
    <span>{title}</span>
    {details.length > 0 && <small className="source-name-detail">{details.join(' — ')}</small>}
  </span>
}

function hasPeriodDuplicates(table: DataTable, field: string) {
  const columns = periodDuplicates.get(table) ?? new Map<string, boolean>()
  if (!columns.has(field)) {
    const seen = new Set<string>()
    columns.set(field, table.rows.some((row) => {
      const value = row[field]
      if (value == null) return false
      const key = value instanceof Date ? `date:${+value}` : `${typeof value}:${String(value)}`
      if (seen.has(key)) return true
      seen.add(key); return false
    }))
    periodDuplicates.set(table, columns)
  }
  return columns.get(field)!
}

export function SourceFieldOptions({ table, columns }: { table: DataTable; columns: string[] }) {
  if (!table.sources?.length) return <>{columns.map((column) => <option key={column}>{column}</option>)}</>
  const available = new Set(columns)
  return <>{sourceGroups(table).filter((group) => Object.values(group.fields).some((field) => available.has(field))).map((group) => <optgroup label={group.name} key={group.id}>{group.table.columns.filter((field) => available.has(group.fields[field])).map((field) => <option value={group.fields[field]} key={field}>{field}</option>)}</optgroup>)}</>
}
export function SourceAlignmentControl({ table, config, group, onChange, active = true }: { table: DataTable; config: ChartConfig; group: SourceGroup; onChange(config: ChartConfig): void; active?: boolean }) {
  const status = sourceAlignment(table, config, group)
  const joining = usedSources(table, config).length > 1
  if (isDistributionChart(config.kind)) return <small className="source-match-status">Наблюдения источника используются отдельно, без объединения по строкам.</small>
  const owner = Object.values(group.fields).includes(config.xField)
  const separateKey = isScatterChart(config.kind) || config.kind === 'sankey' || isMapChart(config.kind)
  const patch = (values: Partial<SourceMapping>) => onChange({ ...config, sourceMappings: { ...config.sourceMappings, [group.id]: { ...status.mapping, ...values } } })
  const main = sourceGroups(table).find((source) => Object.values(source.fields).includes(config.xField))
  const mainField = main && sourceAlignment(table, config, main).mapping.xField
  const type = mainField && main?.types[mainField]
  return <div className="source-alignment">
    {(!owner || separateKey) && <label>{separateKey ? 'Связать строки по' : 'Период / категории'}<select aria-label={`Сопоставлять по · ${group.name}`} value={status.mapping.xField} onChange={(event) => patch({ xField: event.target.value })}>
      <option value="">Выберите колонку…</option>
      {group.table.columns.map((field) => <option value={field} disabled={!owner && Boolean(type && group.types[field] !== type)} key={field}>{field}</option>)}
    </select></label>}
    {active && !owner && !status.incompatible && <small className="source-match-status">Совпало категорий: {status.overlap}{status.missing ? `, пропусков: ${status.missing}` : ''}. Сопоставление по значениям.</small>}
    {active && joining && status.ambiguousFields.length > 0 && <small role="status">Разные подписи «{status.ambiguousFields.join(', ')}» соответствуют одной категории. Выберите строки одной группы в проверке данных или другую колонку сопоставления.</small>}
    {active && status.differentFrequency && <small role="status">Периодичность источников отличается. Совмещаются только совпадающие даты, без пересчёта значений.</small>}
    {status.incompatible && <small role="status">Укажите колонку того же типа, что и ось X. Тип можно изменить в проверке данных.</small>}
    {active && joining && status.needsAggregation && status.duplicates > 0 && <label>Повторяющиеся категории ({status.duplicates})<select aria-label={`Повторы · ${group.name}`} value={status.mapping.aggregation ?? (config.aggregation === 'none' ? '' : config.aggregation)} onChange={(event) => patch({ aggregation: (event.target.value || undefined) as SourceMapping['aggregation'] })}>
      <option value="">Выберите, как объединять…</option><option value="sum">Сумма</option><option value="average">Среднее</option><option value="min">Минимум</option><option value="max">Максимум</option><option value="count">Количество значений</option>
    </select><small>Без выбранного способа повторяющиеся числовые значения этого источника не объединяются.</small></label>}
  </div>
}
export function SourceMeasureList({ table, columns, config, onChange, onToggleField, selectedFields = config.yFields, disabledFields = [], showSourcePeriod = true }: { table: DataTable; columns: string[]; config: ChartConfig; onChange(config: ChartConfig): void; onToggleField(field: string): void; selectedFields?: string[]; disabledFields?: string[]; showSourcePeriod?: boolean }) {
  const available = new Set(columns)
  const perMetric = supportsMetricPeriods(config)
  const grouped = Boolean(sourceRoot(table).sources?.length)
  const sharedPeriods = grouped && perMetric && showSourcePeriod
  if (!sharedPeriods && !columns.some((field) => !perMetric || field !== config.xField)) return <small>Нет доступных показателей. Проверьте типы столбцов.</small>
  return <div className="source-measure-list">{sourceGroups(table).filter((group) => !config.dataSourceIds || config.dataSourceIds.includes(group.id)).map((group) => {
    const period = perMetric ? sourceMapping(table, config, group).xField : ''
    const fields = group.table.columns.filter((field) => available.has(group.fields[field]) && (field !== period || selectedFields.includes(group.fields[field])))
    const count = fields.filter((field) => selectedFields.includes(group.fields[field])).length
    if (!fields.length && !sharedPeriods) return null
    const incompatible = !perMetric && !isDistributionChart(config.kind) && sourceAlignment(table, config, group).incompatible
    const content = <>
      {sharedPeriods && <SourcePeriodControl table={table} config={config} group={group} onChange={onChange}/>}
      {grouped && !perMetric && !isDistributionChart(config.kind) && <SourceAlignmentControl table={table} config={config} group={group} onChange={onChange} active={count > 0}/>}
      {!!fields.length && <div className="y-field-list">{fields.map((field) => {
        const alias = group.fields[field], selected = selectedFields.includes(alias)
        const mapping = perMetric && selected ? metricMapping(table, config, group, alias) : undefined
        const advanced = mapping && (mapping.aggregation !== undefined || config.timeAlignment && config.timeAlignment !== 'original' || grouped && hasPeriodDuplicates(group.table, mapping.xField))
        const label = grouped ? `${field} · ${group.name}` : field
        const checkbox = <SettingsCheckbox className="chart-data-checkbox" ariaLabel={label} isSelected={selected} isDisabled={disabledFields.includes(alias) || incompatible && !selected} onChange={() => onToggleField(alias)}>{field}</SettingsCheckbox>
        return <SourceMetric key={field} label={label} checkbox={checkbox} options={advanced && <MetricAggregationControl config={config} alias={alias} label={label} mapping={mapping} onChange={onChange}/>}/>
      })}</div>}
    </>
    return grouped ? <details className="data-source-group source-measure-card" open key={group.id}>
      <summary>
        <Database size={14} aria-hidden="true"/>
        <SourceName name={group.name}/>
        <small className="source-measure-count">{count} из {fields.length}<span className="sr-only"> {fields.length % 10 === 1 && fields.length % 100 !== 11 ? 'показателя' : 'показателей'}</span></small>
      </summary>
      {content}
    </details> : <div key={group.id}>{content}</div>
  })}</div>
}
function SourceMetric({ label, checkbox, options }: { label: string; checkbox: ReactNode; options: ReactNode }) {
  const [open, setOpen] = useState(false)
  return <div className="source-metric">
    <div className="source-metric-row">{checkbox}{options && <button type="button" className="source-metric-toggle" aria-label={`Настройки показателя · ${label}`} aria-expanded={open} onClick={() => setOpen(!open)}><SlidersHorizontal size={14} aria-hidden="true"/></button>}</div>
    {open && options && <div className="source-metric-settings">{options}</div>}
  </div>
}

function MetricAggregationControl({ config, alias, label, mapping, onChange }: { config: ChartConfig; alias: string; label: string; mapping: SourceMapping; onChange(config: ChartConfig): void }) {
  return <label>Значения за период<select aria-label={`Объединять значения · ${label}`} value={mapping.aggregation ?? (config.timeAlignment && config.timeAlignment !== 'original' ? 'average' : config.aggregation)} onChange={(event) => onChange({
    ...config, seriesMappings: { ...config.seriesMappings, [alias]: { ...mapping, aggregation: event.target.value as SourceMapping['aggregation'] } },
  })}><option value="none">Не объединять повторы</option><option value="sum">Сумма</option><option value="average">Среднее</option><option value="min">Минимум</option><option value="max">Максимум</option><option value="count">Количество</option></select></label>
}

function SourcePeriodControl({ table, config, group, onChange }: { table: DataTable; config: ChartConfig; group: SourceGroup; onChange(config: ChartConfig): void }) {
  const status = sourceAlignment(table, config, group)
  const owners = new Set(Object.values(group.fields))
  const owner = owners.has(config.xField)
  const selected = (config.yFields.length ? config.yFields : [config.yField]).filter((alias) => owners.has(alias))
  const metricPeriods = new Set(selected.map((alias) => metricMapping(table, config, group, alias).xField))
  const customPeriods = metricPeriods.size > 1 || metricPeriods.size === 1 && !metricPeriods.has(status.mapping.xField)
  return <div className="source-period">
    <label>Период / ось X<select aria-label={`Период / ось X · ${group.name}`} value={customPeriods ? '' : status.mapping.xField} onChange={(event) => onChange(setSourcePeriod(table, config, group, event.target.value))}>
      <option value="" disabled>{metricPeriods.size > 1 ? 'Разные колонки' : customPeriods ? 'Задан у показателей' : 'Выберите колонку…'}</option>
      {group.table.columns.map((field) => <option key={field} disabled={selected.includes(group.fields[field]) && field !== status.mapping.xField}>{field}</option>)}
    </select></label>
    {customPeriods && <small>Выберите общую колонку для всех показателей источника.</small>}
    {!owner && status.incompatible && !customPeriods && <small role="status">Выберите колонку того же типа, что и ось X.</small>}
    {status.differentFrequency && selected.length > 0 && <small role="status">Периодичность отличается. Совмещаются только совпадающие даты.</small>}
  </div>
}

export function SourcePeriods({ table, config, onChange }: { table: DataTable; config: ChartConfig; onChange(config: ChartConfig): void }) {
  return <div className="source-role-alignment">
    <strong>Период по источникам</strong>
    {sourceGroups(table).filter((group) => !config.dataSourceIds || config.dataSourceIds.includes(group.id)).map((group) => <details className="data-source-group source-measure-card" open key={group.id}>
      <summary><Database size={14} aria-hidden="true"/><SourceName name={group.name}/></summary>
      <SourcePeriodControl table={table} config={config} group={group} onChange={onChange}/>
    </details>)}
  </div>
}
export function ConnectIrregularPoints({ table, config, onChange }: { table: DataTable; config: ChartConfig; onChange(config: ChartConfig): void }) {
  if (!supportsIrregularPointConnections(config.kind)) return null
  const groups = sourceGroups(table)
  const dated = groups.some((group) => Object.entries(group.fields).some(([field, alias]) => alias === config.xField && group.types[field] === 'date'))
    || config.yFields.some((alias) => groups.some((group) => Object.values(group.fields).includes(alias) && group.types[metricMapping(table, config, group, alias).xField] === 'date'))
  if (!dated) return null
  return <div className="connect-irregular-points">
    <SettingsCheckbox className="chart-data-checkbox" isSelected={config.connectIrregularPoints !== false} onChange={(connectIrregularPoints) => onChange({ ...config, connectIrregularPoints })}>Соединять точки между периодами</SettingsCheckbox>
    <small>Линия проходит через даты, на которые у ряда нет наблюдения. Пропуски внутри ряда задаются в его настройках.</small>
  </div>
}
export function SourceRoleAlignment({ table, config, onChange }: { table: DataTable; config: ChartConfig; onChange(config: ChartConfig): void }) {
  if (!sourceRoot(table).sources?.length || isDistributionChart(config.kind)) return null
  const groups = usedSources(table, config)
  if (groups.length < 2) return null
  return <div className="source-role-alignment">
    <strong>Сопоставление источников</strong>
    {groups.filter((group) => !Object.values(group.fields).includes(config.xField) || isScatterChart(config.kind) || config.kind === 'sankey' || isMapChart(config.kind)).map((group) => (
      <details className="data-source-group" key={group.id} open>
        <summary><SourceName name={group.name}/></summary>
        <SourceAlignmentControl table={table} config={config} group={group} onChange={onChange}/>
      </details>
    ))}
  </div>
}
