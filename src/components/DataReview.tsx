import { useMemo, useState } from 'react'
import { Pagination, Tabs } from '@heroui/react'
import { ArrowRightLeft, CalendarDays, ChevronLeft, ChevronRight, Hash, ToggleLeft, TriangleAlert, Type } from 'lucide-react'
import type { ColumnType, DataIssue, DataTable } from '../core/types'
import { formatTimeValue } from '../core/timeFrequency'
import { findDuplicateRowIndices } from '../core/dataQuality'
import type { DataSelection } from '../core/dataSelection'
import { SettingsCheckbox } from './SettingsCheckbox'
import { CompletionCheck } from './CompletionCheck'
import './DataReview.css'

const typeLabels: Record<ColumnType, string> = { text: 'Текст', number: 'Число', date: 'Дата', boolean: 'Логический' }
const typeIcons: Record<ColumnType, string> = { text: 'Aa', number: '#', date: '◷', boolean: '◐' }
const dataTypes = [
  { id: 'text', icon: Type, hint: 'Названия, категории и свободный текст.' },
  { id: 'number', icon: Hash, hint: 'Числовые значения для сравнения и расчётов.' },
  { id: 'date', icon: CalendarDays, hint: 'Даты и периоды для временных рядов.' },
  { id: 'boolean', icon: ToggleLeft, hint: 'Два значения: да и нет, истина и ложь.' },
] as const

interface Props {
  table: DataTable
  types: Record<string, ColumnType>
  issues: DataIssue[]
  dataSelection?: DataSelection
  onSelectionChange(selection?: DataSelection): void
  onEditHeader(column: string, value: string): string
  onRename(oldName: string, newName: string): void
  onType(column: string, type: ColumnType): void
  onConfigureDate(column: string): void
  onEditCell(rowIndex: number, column: string, value: string): void
  onRemoveDuplicates(): void
  onDeleteRows(indices: number[]): void
  onDeleteColumns(columns: string[]): void
  onTransform?(column: string, operation: 'fill' | 'change'): void
  onTranspose(): void
}

export function DataReview({ table, types, issues, dataSelection, onSelectionChange, onRename, onEditHeader, onType, onConfigureDate, onEditCell, onRemoveDuplicates, onDeleteRows, onDeleteColumns, onTranspose, onTransform }: Props) {
  const [selectedHeader, setSelectedHeader] = useState(false)
  const originalText = (value: unknown) => value instanceof Date ? value.toLocaleDateString('ru-RU') : value == null ? 'пропуск' : String(value)
  const [selectedColumn, setSelectedColumn] = useState(table.columns[0])
  const [editing, setEditing] = useState<{ row: number; column: string; value: string } | null>(null)
  const [page, setPage] = useState(() => Math.floor((dataSelection?.rows[0] ?? 0) / 100))
  const [pageSize, setPageSize] = useState(100)
  const selectedRows = useMemo(() => new Set(dataSelection?.rows), [dataSelection?.rows])
  const selectedColumns = useMemo(() => new Set(dataSelection?.columns), [dataSelection?.columns])
  const activeColumn = table.columns.includes(selectedColumn) ? selectedColumn : table.columns[0]
  const datasetIssues = issues.filter((issue) => !issue.column)
  const duplicateRows = useMemo(() => new Set(findDuplicateRowIndices(table)), [table])
  const normalization = table.normalizations?.[activeColumn]
  const timeProfile = table.timeProfiles?.[activeColumn]
  const values = useMemo(() => table.rows.map((row) => row[activeColumn]), [activeColumn, table.rows])
  const missingCount = useMemo(() => values.filter((value) => value == null || value === '').length, [values])
  const uniqueCount = useMemo(() => new Set(values.filter((value) => value != null).map(String)).size, [values])
  const totalPages = Math.max(1, Math.ceil(table.rows.length / pageSize))
  const safePage = Math.min(page, totalPages - 1)
  const pageStart = safePage * pageSize
  const pageIndices = Array.from({ length: Math.min(pageSize, table.rows.length - pageStart) }, (_, index) => pageStart + index)
  const selectedRowCount = selectedRows.size + Number(selectedHeader)
  const criticalIssues = issues.filter((issue) => issue.severity === 'critical').length
  const editSelection = (dimension: keyof DataSelection, set: Set<number>, indices: number[], checked: boolean) => {
    const next = new Set(set)
    indices.forEach((index) => checked ? next.add(index) : next.delete(index))
    const selection = { rows: dataSelection?.rows ?? [], columns: dataSelection?.columns ?? [], [dimension]: [...next].sort((a, b) => a - b) }
    onSelectionChange(selection.rows.length || selection.columns.length ? selection : undefined)
  }

  const severityFor = (column: string) => {
    const found = issues.filter((issue) => issue.column === column)
    return found.some((issue) => issue.severity === 'critical') ? 'critical' : found.some((issue) => issue.severity === 'warning') ? 'warning' : 'clean'
  }
  const rename = (newName: string) => {
    const clean = newName.trim()
    if (clean && clean !== activeColumn && !table.columns.includes(clean)) {
      onRename(activeColumn, clean); setSelectedColumn(clean)
    }
  }
  const activeSeverity = severityFor(activeColumn)
  const activeSeverityLabel = activeSeverity === 'clean' ? 'Проблем не обнаружено' : activeSeverity === 'warning' ? 'Требует проверки' : 'Обнаружена критическая проблема'

  return (
    <div className="review-card">
      <div className="review-summary">
        <div><strong>{table.rows.length.toLocaleString('ru-RU')}</strong><span>строк</span></div>
        <div><strong>{table.columns.length}</strong><span>столбцов</span></div>
        <div className={`review-status ${!table.rows.length ? 'warning' : criticalIssues ? 'critical' : issues.length ? 'warning' : 'clean'}`}><i/>{!table.rows.length ? 'Нет строк данных' : criticalIssues ? `${criticalIssues} критич.` : issues.length ? `${issues.length} требуют проверки` : 'Проблем нет'}</div>
      </div>
      {datasetIssues.length > 0 && <div className="dataset-warnings">{datasetIssues.map((issue, index) => <div className={`file-warning ${issue.kind ?? ''}`} key={index}><strong><TriangleAlert size={15}/>{issue.kind === 'duplicate' ? 'Найдены дубликаты' : 'Набор требует внимания'}</strong><span>{issue.message}{issue.examples?.length ? ` · ${issue.examples.join(', ')}` : ''}</span>{issue.kind === 'duplicate' && <button onClick={onRemoveDuplicates}>Удалить дубликаты</button>}</div>)}</div>}

      <div className="review-layout">
        <div className="review-table-wrap">
          <div className="table-toolbar"><div><button className="transpose-table" disabled={table.columns.length < 2 || !table.rows.length} onClick={onTranspose} title="Первая колонка станет заголовками новых столбцов"><ArrowRightLeft size={14}/>Транспонировать</button>{selectedRowCount > 0 && <button className="delete-rows" disabled={selectedRowCount === table.rows.length + 1} onClick={() => { onDeleteRows([...(selectedHeader ? [0] : []), ...[...selectedRows].map((index) => index + 1)]); setSelectedHeader(false) }}>Удалить строки ({selectedRowCount})</button>}{selectedColumns.size > 0 && <button className="delete-columns" disabled={selectedColumns.size === table.columns.length} title={selectedColumns.size === table.columns.length ? 'Нельзя удалить все столбцы' : 'Удалить отмеченные столбцы'} onClick={() => { const removed = [...selectedColumns].map((index) => table.columns[index]); const nextActive = table.columns.find((_, index) => !selectedColumns.has(index)); onDeleteColumns(removed); if (removed.includes(activeColumn) && nextActive) setSelectedColumn(nextActive) }}>Удалить столбцы ({selectedColumns.size})</button>}{(dataSelection || selectedHeader) && <button type="button" className="transpose-table" onClick={() => { onSelectionChange(undefined); setSelectedHeader(false) }}>Снять отметки</button>}</div><label><span className="sr-only">Строк на странице</span><select aria-label="Строк на странице" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0) }}><option>50</option><option>100</option><option>250</option></select></label></div>
          <table className="review-table">
            <thead><tr><th className="row-number"><div><SettingsCheckbox className="table-select-checkbox" ariaLabel="Выбрать строку 1" isSelected={selectedHeader} onChange={setSelectedHeader}><span className="sr-only">Выбрать строку</span></SettingsCheckbox><b>1</b></div></th>{table.columns.map((column, index) => {
              const severity = severityFor(column)
              const originalHeader = table.headerEdits && Object.hasOwn(table.headerEdits, column) ? table.headerEdits[column] : undefined
              const header = table.headerRow && Object.hasOwn(table.headerRow, column) ? table.headerRow[column] : column
              const isEditing = editing?.row === -1 && editing.column === column
              return <th key={column} className={`column-head ${selectedHeader ? 'selected-header' : ''} ${originalHeader !== undefined && originalHeader !== header ? 'changed-cell' : ''} ${severity} ${activeColumn === column ? 'selected' : ''} ${selectedColumns.has(index) ? 'checked-column' : ''}`} title={originalHeader !== undefined && originalHeader !== header ? `До изменения: ${originalText(originalHeader)}` : undefined} onClick={() => setSelectedColumn(column)}>
                <div className="column-title"><span onClick={(event) => event.stopPropagation()}><SettingsCheckbox className="table-select-checkbox" ariaLabel={`Выбрать столбец ${column}`} isSelected={selectedColumns.has(index)} onChange={(checked) => editSelection('columns', selectedColumns, [index], checked)}><span className="sr-only">Выбрать столбец</span></SettingsCheckbox></span><span className="quality-dot"/>{isEditing ? <input autoFocus aria-label={`Изменить ${column}, строка 1`} value={editing.value} onClick={(event) => event.stopPropagation()} onChange={(event) => setEditing({ ...editing, value: event.target.value })} onBlur={(event) => { if (event.currentTarget.dataset.cancelled !== 'true') setSelectedColumn(onEditHeader(column, editing.value)); setEditing(null) }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { event.currentTarget.dataset.cancelled = 'true'; event.currentTarget.blur() } }}/> : <strong onDoubleClick={() => setEditing({ row: -1, column, value: header ?? '' })}>{header || <span>пропуск</span>}</strong>}</div>
                <div className="column-meta"><span className="type-pill"><b>{typeIcons[types[column]]}</b>{typeLabels[types[column]]}</span>{table.timeProfiles?.[column] && types[column] === 'date' && <span>{table.timeProfiles[column].label}</span>}</div>
              </th>
            })}</tr></thead>
            <tbody>{pageIndices.map((rowIndex) => { const row = table.rows[rowIndex]; const emptyRow = table.columns.every((column) => row[column] == null || row[column] === ''); return <tr className={`${emptyRow ? 'empty-row' : duplicateRows.has(rowIndex) ? 'duplicate-row' : ''} ${selectedRows.has(rowIndex) ? 'selected-row' : ''}`} key={rowIndex}><td className="row-number"><SettingsCheckbox className="table-select-checkbox" ariaLabel={`Выбрать строку ${rowIndex + 2}`} isSelected={selectedRows.has(rowIndex)} onChange={(checked) => editSelection('rows', selectedRows, [rowIndex], checked)}><span className="sr-only">Выбрать строку</span></SettingsCheckbox><b>{rowIndex + 2}</b>{!emptyRow && duplicateRows.has(rowIndex) && <span className="duplicate-row-marker" title="Дубликат" aria-label="Дубликат"/>}</td>{table.columns.map((column, columnIndex) => {
              const empty = row[column] == null || row[column] === ''
              const isEditing = editing?.row === rowIndex && editing.column === column
              const imputed = table.imputedCells?.[column]?.[rowIndex]
              const source = row[column] instanceof Date ? formatTimeValue(row[column], undefined, 'day-month-year') : table.rawRows?.[rowIndex]?.[column] ?? row[column]
              const edit = table.cellEdits?.[column]?.[rowIndex]
              return <td data-edited={edit ? 'true' : undefined} title={edit ? `До изменения: ${originalText(edit.value)}` : imputed ? `Восстановлено методом: ${imputed.method}` : undefined} className={`${types[column] === 'number' ? 'numeric-cell' : ''} ${empty && !emptyRow ? 'missing-cell' : ''} ${activeColumn === column ? 'selected-cell' : ''} ${isEditing ? 'editing-cell' : ''} ${imputed ? 'imputed-cell' : ''} ${edit ? 'changed-cell' : ''}`} onClick={() => setSelectedColumn(column)} onDoubleClick={() => setEditing({ row: rowIndex, column, value: String(source ?? '') })} key={column}>{isEditing ? <input autoFocus aria-label={`Изменить ${column}, строка ${rowIndex + 2}`} placeholder={types[column] === 'date' ? 'ДД.ММ.ГГГГ' : undefined} value={editing.value} onChange={(event) => setEditing({ ...editing, value: event.target.value })} onBlur={(event) => { if (event.currentTarget.dataset.cancelled !== 'true' && editing.value !== String(source ?? '')) onEditCell(rowIndex, column, editing.value); setEditing(null) }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { event.currentTarget.dataset.cancelled = 'true'; event.currentTarget.blur() } }}/> : <>{imputed && <i className="imputed-mark">∿</i>}{emptyRow ? columnIndex === 0 && <span className="empty-row-label">Пустая строка</span> : empty ? <span>пропуск</span> : row[column] instanceof Date ? row[column].toLocaleDateString('ru-RU') : String(row[column])}</>}</td>
            })}</tr>})}</tbody>
          </table>
          <Pagination className="table-pagination" size="sm">
            <Pagination.Summary>{safePage === 0 ? 1 : pageStart + 2}–{Math.min(pageStart + pageSize, table.rows.length) + 1} из {(table.rows.length + 1).toLocaleString('ru-RU')}</Pagination.Summary>
            <Pagination.Content>
              <Pagination.Item><Pagination.Previous aria-label="Предыдущая страница" isDisabled={safePage === 0} onPress={() => setPage(safePage - 1)}><Pagination.PreviousIcon><ChevronLeft size={15}/></Pagination.PreviousIcon></Pagination.Previous></Pagination.Item>
              {safePage > 0 && <Pagination.Item><Pagination.Link onPress={() => setPage(0)}>1</Pagination.Link></Pagination.Item>}
              {safePage > 1 && <Pagination.Item><Pagination.Ellipsis /></Pagination.Item>}
              <Pagination.Item><Pagination.Link isActive>{safePage + 1}</Pagination.Link></Pagination.Item>
              {safePage < totalPages - 2 && <Pagination.Item><Pagination.Ellipsis /></Pagination.Item>}
              {safePage < totalPages - 1 && <Pagination.Item><Pagination.Link onPress={() => setPage(totalPages - 1)}>{totalPages}</Pagination.Link></Pagination.Item>}
              <Pagination.Item><Pagination.Next aria-label="Следующая страница" isDisabled={safePage >= totalPages - 1} onPress={() => setPage(safePage + 1)}><Pagination.NextIcon><ChevronRight size={15}/></Pagination.NextIcon></Pagination.Next></Pagination.Item>
            </Pagination.Content>
          </Pagination>
        </div>

        <aside className="column-inspector">
          <div className="inspector-heading">
            <div><h3>{activeColumn}</h3><span>{typeLabels[types[activeColumn]]}</span></div>
            <span className={`inspector-status ${activeSeverity}`} role="img" aria-label={activeSeverityLabel} title={activeSeverityLabel}>
              {activeSeverity === 'clean' ? <CompletionCheck/> : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 5v9m0 3.2V19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="butt"/>
                </svg>
              )}
            </span>
          </div>
          <div className="inspector-section"><label>Название<input defaultValue={activeColumn} key={activeColumn} onBlur={(event) => rename(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}/></label><section className="column-type-picker" aria-label="Тип данных"><div className="column-type-heading"><span>Тип данных</span><strong aria-live="polite">{typeLabels[types[activeColumn]]}</strong></div>
            <Tabs className="settings-tabs column-type-tabs" selectedKey={types[activeColumn] ?? 'text'} onSelectionChange={(key) => { if (key !== types[activeColumn]) onType(activeColumn, String(key) as ColumnType) }}>
              <Tabs.ListContainer><Tabs.List aria-label="Тип данных столбца">{dataTypes.map(({ id, icon: Icon }) => <Tabs.Tab id={id} key={id}><span title={typeLabels[id]} aria-hidden="true"><Icon aria-hidden="true" size={18}/></span><span className="sr-only">{typeLabels[id]}</span></Tabs.Tab>)}</Tabs.List></Tabs.ListContainer>
              {dataTypes.map(({ id, hint }) => <Tabs.Panel id={id} key={id}><p className="column-type-description">{hint}</p></Tabs.Panel>)}
            </Tabs>
          </section></div>

          {types[activeColumn] === 'date' && <div className="inspector-section date-settings"><div className="inspector-section-title"><span>Временные данные</span>{timeProfile && <b>{timeProfile.confidence}%</b>}</div>{timeProfile && <div className="frequency-card"><span>Периодичность</span><strong>{timeProfile.label}</strong></div>}<button className="date-format-button" onClick={() => onConfigureDate(activeColumn)}><span><CalendarDays size={18} aria-hidden="true"/></span><div><strong>Формат даты</strong><small>{table.dateRules?.[activeColumn]?.format ?? 'Распознан автоматически'}</small></div><ChevronRight size={18} aria-hidden="true"/></button></div>}

          <div className="inspector-section"><div className="inspector-section-title"><span>Качество данных</span></div><div className="column-stats"><div><strong>{table.rows.length - missingCount}</strong><small>заполнено</small></div><div className={missingCount ? 'has-missing' : ''}><strong>{missingCount}</strong><small>пропусков</small></div><div><strong>{uniqueCount}</strong><small>уникальных</small></div></div></div>

          {issues.some((issue) => issue.column === activeColumn) && <div className="inspector-section"><div className="inspector-section-title"><span>Что проверить</span></div><ul className="column-issues">{issues.filter((issue) => issue.column === activeColumn).map((issue, index) => <li key={index}><p>{issue.message}</p>{issue.examples?.length ? <small>{issue.examples.join(' · ')}</small> : null}{(issue.kind === 'time-gap' || (issue.kind === 'missing' && types[activeColumn] === 'number')) && onTransform && <button onClick={() => onTransform(activeColumn, 'fill')}>Обработать пропуски <ChevronRight size={14}/></button>}{(issue.kind === 'invalid' || issue.kind === 'ambiguous') && types[activeColumn] === 'date' && <button onClick={() => onConfigureDate(activeColumn)}>Проверить формат даты <ChevronRight size={14}/></button>}</li>)}</ul></div>}

          {normalization && <div className="inspector-section auto-rule"><div className="inspector-section-title"><span>Обработка</span></div><p>Формат <b>{normalization.format}</b></p><div><span>Преобразовано</span><b>{normalization.converted}</b></div><div><span>Уверенность</span><b>{normalization.confidence}%</b></div></div>}
        </aside>
      </div>
    </div>
  )
}
