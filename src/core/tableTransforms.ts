import { removeRows } from './dataQuality'
import type { ColumnType, DataRow, DataTable, DataValue } from './types'

export type FilterOperator = 'in' | 'not-in' | 'contains' | 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'empty' | 'not-empty'
export interface FilterRule { column: string; operator: FilterOperator; value: string; upper: string; values: string[] }
export const newFilterRule = (column: string, type?: ColumnType): FilterRule => ({ column, operator: type === 'number' ? 'gte' : type === 'date' ? 'not-empty' : 'in', value: '', upper: '', values: [] })
export const filterValueKey = (value: DataValue | undefined) => value == null || value === '' ? 'missing' : JSON.stringify([typeof value, value])
const missing = (value: DataValue | undefined) => value == null || value === ''
const filterNumber = (value: string) => {
  const normalized = value.trim().replaceAll(',', '.')
  const parsed = Number(normalized)
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized) || !Number.isFinite(parsed)) throw new Error('Укажите числовое значение фильтра')
  return parsed
}

export function filterTable(table: DataTable, types: Record<string, ColumnType>, rules: FilterRule[], match: 'all' | 'any'): DataTable {
  if (!rules.length) throw new Error('Добавьте хотя бы одно условие')
  const predicates = rules.map((rule) => {
    if (!table.columns.includes(rule.column)) throw new Error('Выберите столбец для каждого условия')
    if (rule.operator === 'empty') return (row: DataRow) => missing(row[rule.column])
    if (rule.operator === 'not-empty') return (row: DataRow) => !missing(row[rule.column])
    if (rule.operator === 'in' || rule.operator === 'not-in') {
      if (!rule.values.length) throw new Error('Выберите хотя бы одно значение категории')
      const selected = new Set(rule.values)
      return (row: DataRow) => selected.has(filterValueKey(row[rule.column])) === (rule.operator === 'in')
    }
    if (rule.operator === 'contains') {
      if (!rule.value.trim()) throw new Error('Укажите текст для поиска')
      const text = rule.value.trim().toLocaleLowerCase('ru-RU')
      return (row: DataRow) => typeof row[rule.column] === 'string' && (row[rule.column] as string).toLocaleLowerCase('ru-RU').includes(text)
    }
    if (types[rule.column] !== 'number') throw new Error('Числовое сравнение доступно для числовых столбцов')
    const value = filterNumber(rule.value), upper = rule.operator === 'between' ? filterNumber(rule.upper) : undefined
    if (upper != null && value > upper) throw new Error('Нижняя граница должна быть не больше верхней')
    return (row: DataRow) => {
      const cell = row[rule.column]
      if (typeof cell !== 'number' || !Number.isFinite(cell)) return false
      switch (rule.operator) {
        case 'eq': return cell === value
        case 'ne': return cell !== value
        case 'gt': return cell > value
        case 'gte': return cell >= value
        case 'lt': return cell < value
        case 'lte': return cell <= value
        case 'between': return cell >= value && cell <= upper!
        default: throw new Error('Неизвестное условие фильтра')
      }
    }
  })
  const removed = table.rows.flatMap((row, index) => (match === 'all' ? predicates.every((predicate) => predicate(row)) : predicates.some((predicate) => predicate(row))) ? [] : [index])
  if (removed.length === table.rows.length) throw new Error('Ни одна строка не подходит. Измените условия фильтра')
  return removeRows(table, removed)
}

export const formulaReference = (column: string) => `[${column.replaceAll(']', ']]')}]`
type FormulaNode = { type: 'number'; value: number } | { type: 'column'; name: string } | { type: 'unary'; sign: '+' | '-'; child: FormulaNode } | { type: 'sqrt'; child: FormulaNode } | { type: 'binary'; operator: string; left: FormulaNode; right: FormulaNode }
type FormulaToken = { type: 'number'; value: number } | { type: 'column'; name: string } | { type: 'sqrt' } | { type: 'symbol'; value: string }

export function compileFormula(expression: string, numericColumns: string[]): FormulaNode {
  if (!expression.trim()) throw new Error('Введите формулу или вставьте название столбца')
  if (expression.length > 2000) throw new Error('Формула слишком длинная: максимум 2000 символов')
  const tokens: FormulaToken[] = []
  let position = 0
  while (position < expression.length) {
    const char = expression[position]
    if (/\s/.test(char)) { position++; continue }
    if (char === '[') {
      let name = '', closed = false; position++
      while (position < expression.length) {
        if (expression[position] === ']') {
          if (expression[position + 1] === ']') { name += ']'; position += 2; continue }
          closed = true; position++; break
        }
        name += expression[position++]
      }
      if (!closed) throw new Error('Закройте название столбца квадратной скобкой')
      if (!numericColumns.includes(name)) throw new Error(`«${name}» — неизвестный или нечисловой столбец`)
      tokens.push({ type: 'column', name })
    } else {
      const number = expression.slice(position).match(/^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?/i)?.[0]
      if (number) {
        const value = Number(number.replace(',', '.'))
        if (!Number.isFinite(value)) throw new Error('Число в формуле слишком большое')
        tokens.push({ type: 'number', value }); position += number.length
      } else if (/^sqrt\b/.test(expression.slice(position))) { tokens.push({ type: 'sqrt' }); position += 4 }
      else if ('+-*/^()−×÷'.includes(char)) { tokens.push({ type: 'symbol', value: char === '−' ? '-' : char === '×' ? '*' : char === '÷' ? '/' : char }); position++ }
      else throw new Error(`Неизвестный символ «${char}». Используйте столбцы в [скобках], числа, + − * / ^ и sqrt(...)`)
    }
    if (tokens.length > 512) throw new Error('Формула слишком сложная')
  }
  let cursor = 0
  const symbol = () => tokens[cursor]?.type === 'symbol' ? (tokens[cursor] as Extract<FormulaToken, { type: 'symbol' }>).value : ''
  const parse = (minimum = 0, depth = 0): FormulaNode => {
    if (depth > 64) throw new Error('Слишком много вложенных скобок')
    const token = tokens[cursor++]
    if (!token) throw new Error('После оператора нужно число или столбец')
    let left: FormulaNode
    if (token.type === 'number' || token.type === 'column') left = token
    else if (token.type === 'sqrt') {
      if (symbol() !== '(') throw new Error('После sqrt нужна открывающая скобка')
      cursor++
      left = { type: 'sqrt', child: parse(0, depth + 1) }
      if (symbol() !== ')') throw new Error('Закройте скобку sqrt')
      cursor++
    }
    else if (token.value === '+' || token.value === '-') left = { type: 'unary', sign: token.value, child: parse(3, depth + 1) }
    else if (token.value === '(') {
      left = parse(0, depth + 1)
      if (symbol() !== ')') throw new Error('Закройте круглую скобку')
      cursor++
    } else throw new Error('Ожидается число, столбец или открывающая скобка')
    while (true) {
      const operator = symbol(), precedence = operator === '+' || operator === '-' ? 1 : operator === '*' || operator === '/' ? 2 : operator === '^' ? 3 : 0
      if (!precedence || precedence < minimum) break
      cursor++
      left = { type: 'binary', operator, left, right: parse(operator === '^' ? precedence : precedence + 1, depth + 1) }
    }
    return left
  }
  const root = parse()
  if (cursor !== tokens.length) throw new Error('Между значениями нужен оператор; проверьте скобки')
  return root
}

type Calculation = { value: number; reason?: never } | { value: null; reason: 'missing' | 'zero' | 'overflow' | 'domain' }
function evaluateFormula(node: FormulaNode, row: DataRow): Calculation {
  if (node.type === 'number') return { value: node.value }
  if (node.type === 'column') {
    const value = row[node.name]
    return typeof value === 'number' && Number.isFinite(value) ? { value } : { value: null, reason: 'missing' }
  }
  if (node.type === 'sqrt') {
    const child = evaluateFormula(node.child, row)
    if (child.value == null) return child
    return child.value < 0 ? { value: null, reason: 'domain' } : { value: Math.sqrt(child.value) }
  }
  if (node.type === 'unary') { const child = evaluateFormula(node.child, row); return child.value == null ? child : { value: node.sign === '-' ? -child.value : child.value } }
  const left = evaluateFormula(node.left, row), right = evaluateFormula(node.right, row)
  if (left.value == null) return left
  if (right.value == null) return right
  if (node.operator === '/' && right.value === 0) return { value: null, reason: 'zero' }
  if (node.operator === '^' && left.value === 0 && right.value < 0) return { value: null, reason: 'zero' }
  if (node.operator === '^' && left.value < 0 && !Number.isInteger(right.value)) return { value: null, reason: 'domain' }
  const value = node.operator === '^' ? Math.pow(left.value, right.value) : node.operator === '+' ? left.value + right.value : node.operator === '-' ? left.value - right.value : node.operator === '*' ? left.value * right.value : left.value / right.value
  return Number.isFinite(value) ? { value } : { value: null, reason: 'overflow' }
}

export function addFormulaColumn(table: DataTable, types: Record<string, ColumnType>, expression: string, name: string) {
  const column = name.trim()
  if (!column || table.columns.includes(column)) throw new Error('Укажите уникальное название нового столбца')
  const formula = compileFormula(expression, table.columns.filter((field) => types[field] === 'number'))
  const results = table.rows.map((row) => evaluateFormula(formula, row))
  const counts = { missing: 0, zero: 0, overflow: 0, domain: 0 }
  results.forEach((result) => { if (result.reason) counts[result.reason]++ })
  const next: DataTable = {
    ...table, columns: [...table.columns, column],
    rows: table.rows.map((row, index) => ({ ...row, [column]: results[index].value })),
    rawRows: (table.rawRows ?? table.rows).map((row, index) => ({ ...row, [column]: results[index].value })),
  }
  return { table: next, counts }
}
