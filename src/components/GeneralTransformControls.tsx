import { useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { SettingsCheckbox } from './SettingsCheckbox'
import { filterValueKey, formulaReference, newFilterRule, type FilterOperator, type FilterRule } from '../core/tableTransforms'
import type { ColumnType, DataTable, DataValue } from '../core/types'

const labels: Record<FilterOperator, string> = { in: 'Одно из выбранных значений', 'not-in': 'Не входит в выбранные значения', contains: 'Содержит текст', eq: 'Равно', ne: 'Не равно', gt: 'Больше', gte: 'Больше или равно', lt: 'Меньше', lte: 'Меньше или равно', between: 'В диапазоне, включая границы', empty: 'Пустое значение', 'not-empty': 'Непустое значение' }
const displayValue = (value: DataValue | undefined) => value == null || value === '' ? 'Пропуск' : value instanceof Date ? value.toLocaleDateString('ru-RU') : value === true ? 'Да' : value === false ? 'Нет' : String(value)

export function FilterControls({ table, types, rules, match, onRulesChange, onMatchChange }: { table: DataTable; types: Record<string, ColumnType>; rules: FilterRule[]; match: 'all' | 'any'; onRulesChange(rules: FilterRule[]): void; onMatchChange(match: 'all' | 'any'): void }) {
  const update = (index: number, rule: FilterRule) => onRulesChange(rules.map((current, position) => position === index ? rule : current))
  return <>
    <label className="transform-input"><span>Оставить строки, которые подходят</span><select value={match} onChange={(event) => onMatchChange(event.target.value as 'all' | 'any')}><option value="all">Под все условия</option><option value="any">Хотя бы под одно условие</option></select></label>
    <div className="table-filter-rules">{rules.map((rule, index) => <fieldset className="table-filter-rule" key={index}><legend>Условие {index + 1}</legend><button className="remove-filter-rule" type="button" aria-label={`Удалить условие ${index + 1}`} onClick={() => onRulesChange(rules.filter((_, position) => position !== index))}><Trash2 size={15}/></button>
      <label className="transform-input"><span>Столбец</span><select aria-label={`Столбец условия ${index + 1}`} value={rule.column} onChange={(event) => update(index, newFilterRule(event.target.value, types[event.target.value]))}>{table.columns.map((field) => <option key={field}>{field}</option>)}</select></label>
      <label className="transform-input"><span>Условие</span><select aria-label={`Оператор условия ${index + 1}`} value={rule.operator} onChange={(event) => update(index, { ...rule, operator: event.target.value as FilterOperator })}>{(types[rule.column] === 'number' ? ['gte', 'gt', 'lte', 'lt', 'eq', 'ne', 'between', 'empty', 'not-empty'] : types[rule.column] === 'date' ? ['empty', 'not-empty'] : ['in', 'not-in', ...(types[rule.column] === 'text' ? ['contains'] : []), 'empty', 'not-empty']).map((id) => <option key={id} value={id}>{labels[id as FilterOperator]}</option>)}</select></label>
      {(rule.operator === 'in' || rule.operator === 'not-in') && <CategoryValues key={rule.column} table={table} rule={rule} onChange={(values) => update(index, { ...rule, values })}/>}
      {!['in', 'not-in', 'empty', 'not-empty'].includes(rule.operator) && <label className="transform-input"><span>{rule.operator === 'between' ? 'От' : rule.operator === 'contains' ? 'Текст' : 'Значение'}</span><input aria-label={`Значение условия ${index + 1}`} inputMode={rule.operator === 'contains' ? 'text' : 'decimal'} value={rule.value} onChange={(event) => update(index, { ...rule, value: event.target.value })}/></label>}
      {rule.operator === 'between' && <label className="transform-input"><span>До</span><input aria-label={`Верхняя граница условия ${index + 1}`} inputMode="decimal" value={rule.upper} onChange={(event) => update(index, { ...rule, upper: event.target.value })}/></label>}
    </fieldset>)}</div>
    <button type="button" className="transform-secondary-action" disabled={rules.length >= 20} onClick={() => onRulesChange([...rules, newFilterRule(table.columns[0], types[table.columns[0]])])}><Plus size={15}/>Добавить условие</button>
    <p className="transform-context">{rules.length >= 20 ? 'Максимум 20 условий.' : 'Пустые ячейки не проходят числовое сравнение. Для них есть отдельное условие.'}</p>
  </>
}

function CategoryValues({ table, rule, onChange }: { table: DataTable; rule: FilterRule; onChange(values: string[]): void }) {
  const [search, setSearch] = useState('')
  const options = useMemo(() => [...new Map(table.rows.map((row) => [filterValueKey(row[rule.column]), displayValue(row[rule.column])])).entries()], [table, rule.column])
  const found = options.filter(([, label]) => label.toLocaleLowerCase('ru-RU').includes(search.toLocaleLowerCase('ru-RU')))
  return <div className="filter-category-values"><label className="transform-input"><span>Значения категории</span><input aria-label={`Поиск значений ${rule.column}`} type="search" placeholder="Найти значение" value={search} onChange={(event) => setSearch(event.target.value)}/></label><div className="filter-category-actions"><span>Выбрано: {rule.values.length}</span><button type="button" onClick={() => onChange([...new Set([...rule.values, ...found.map(([key]) => key)])])}>Выбрать найденные</button><button type="button" disabled={!rule.values.length} onClick={() => onChange([])}>Очистить</button></div><div className="filter-category-list">{found.slice(0, 100).map(([key, label]) => <SettingsCheckbox key={key} isSelected={rule.values.includes(key)} onChange={(selected) => onChange(selected ? [...rule.values, key] : rule.values.filter((value) => value !== key))}><span>{label}</span></SettingsCheckbox>)}{!found.length && <p>Таких значений нет.</p>}</div>{found.length > 100 && <p className="transform-context">Показаны первые 100 из {found.length}. Уточните поиск или выберите все найденные.</p>}</div>
}

export function FormulaControls({ numeric, expression, name, onExpressionChange, onNameChange }: { numeric: string[]; expression: string; name: string; onExpressionChange(value: string): void; onNameChange(value: string): void }) {
  const input = useRef<HTMLTextAreaElement>(null)
  const insert = (column: string) => {
    const element = input.current, from = element?.selectionStart ?? expression.length, to = element?.selectionEnd ?? from
    const reference = formulaReference(column)
    onExpressionChange(expression.slice(0, from) + reference + expression.slice(to))
    requestAnimationFrame(() => { element?.focus(); element?.setSelectionRange(from + reference.length, from + reference.length) })
  }
  return <>
    <label className="transform-input"><span>Формула</span><textarea ref={input} aria-label="Формула" value={expression} rows={3} maxLength={2000} spellCheck={false} placeholder="[Выручка] - [Расходы]" onChange={(event) => onExpressionChange(event.target.value)}/></label>
    <p className="transform-context">Используйте + − * / ^ и круглые скобки. Степень: [Значение] ^ 2. Квадратный корень: sqrt([Значение]). Названия столбцов вставляются в [квадратных скобках]. Десятичные числа можно писать с точкой или запятой.</p>
    <fieldset className="formula-columns"><legend>Вставить числовой столбец</legend>{numeric.length ? numeric.map((field) => <button type="button" key={field} onClick={() => insert(field)}>{field}</button>) : <p className="transform-context">Нет числовых столбцов. Можно рассчитать константу или исправить тип данных в таблице.</p>}</fieldset>
    <label className="transform-input"><span>Название нового столбца</span><input value={name} onChange={(event) => onNameChange(event.target.value)}/></label>
    <p className="transform-context">Расчёт выполняется для каждой строки. Исходные столбцы сохраняются. Новый столбец хранит результат текущего расчёта. Пустое значение, деление на ноль или недопустимый корень дадут пропуск.</p>
  </>
}
