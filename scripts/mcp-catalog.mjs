// Build only. Neither TypeScript nor the editor UI is loaded by the Vercel function.
import ts from 'typescript'
import { build } from 'esbuild'
import { z } from 'zod'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

const program = ts.createProgram(['src/core/types.ts'], { strict: true, skipLibCheck: true, types: [] })
const checker = program.getTypeChecker()
const source = program.getSourceFile('src/core/types.ts')
const config = source.statements.find(node => ts.isInterfaceDeclaration(node) && node.name.text === 'ChartConfig')
const root = checker.getTypeAtLocation(config)
const fields = checker.getPropertiesOfType(root)
const propertyType = symbol => checker.getTypeOfSymbolAtLocation(symbol, symbol.valueDeclaration ?? config)
const flags = ts.TypeFlags

// Preserve literal unions, inherited styles, optional members, maps and array lengths.
function describe(type, bounds = {}, parents = []) {
  if (type === root) return { $ref: '#/ChartConfig' }
  if (parents.includes(type)) throw Error('New recursive type: ' + checker.typeToString(type))
  const child = (t, limits) => describe(t, limits, [...parents, type])
  if (type.isUnion()) {
    const parts = type.types.filter(t => !(t.flags & flags.Undefined))
    if (parts.length === 1) return child(parts[0], bounds)
    if (parts.every(t => t.flags & flags.BooleanLiteral)) return { type: 'boolean' }
    if (parts.every(t => t.isStringLiteral())) return { type: 'string', enum: parts.map(t => t.value) }
    return { anyOf: parts.map(t => child(t, bounds.anyOf?.find(b => b.type === checker.typeToString(t)) ?? bounds)) }
  }
  if (type.isLiteral()) return { const: type.value }
  if (type.flags & flags.BooleanLiteral) return { const: type.intrinsicName === 'true' }
  if (type.flags & flags.Null) return { type: 'null' }
  if (type.flags & flags.Number) return { ...pick(bounds, ['minimum','maximum','exclusiveMinimum','exclusiveMaximum','multipleOf']), type: bounds.type === 'integer' ? 'integer' : 'number' }
  if (type.flags & flags.String) return { type: 'string', ...pick(bounds, ['minLength','maxLength','pattern','enum']) }
  if (checker.isTupleType(type)) {
    const items = checker.getTypeArguments(type)
    if (!items.every(t => t === items[0])) throw Error('Mixed tuple: ' + checker.typeToString(type))
    return { type: 'array', minItems: items.length, maxItems: items.length, items: child(items[0], bounds.items) }
  }
  if (checker.isArrayType(type)) return { type: 'array', ...pick(bounds, ['minItems','maxItems']), items: child(checker.getTypeArguments(type)[0], bounds.items) }
  const value = type.getStringIndexType()
  if (value) return { type: 'object', additionalProperties: child(value, bounds.additionalProperties) }
  if (!(type.flags & flags.Object)) throw Error('Unsupported setting: ' + checker.typeToString(type))
  const properties = {}, required = []
  for (const prop of type.getProperties()) {
    const t = propertyType(prop)
    if (t.flags & flags.Undefined) continue
    properties[prop.name] = child(t, bounds.properties?.[prop.name])
    if (!(prop.flags & ts.SymbolFlags.Optional)) required.push(prop.name)
  }
  return { type: 'object', properties, required, additionalProperties: false }
}
function pick(obj, keys) {
  return Object.fromEntries(keys.filter(k => Object.hasOwn(obj, k)).map(k => [k, obj[k]]))
}

mkdirSync('node_modules/.tmp', { recursive: true })
await build({ entryPoints: ['src/features/projects/project.ts'], bundle: true, platform: 'node', format: 'esm',
  packages: 'external', outfile: 'node_modules/.tmp/mcp-project.mjs' })
const { chartConfigShape } = await import('../node_modules/.tmp/mcp-project.mjs')
const limits = z.toJSONSchema(z.object(chartConfigShape), { io: 'input', unrepresentable: 'any' }).properties
// Read literal bounds from controls bound directly to one property. Dynamic
// expressions and conflicting limits are deliberately left to the editor.
const controls = new Map()
for (const name of readdirSync('src/components').sort().filter(n => n.endsWith('.tsx'))) {
  const file = ts.createSourceFile(name, readFileSync('src/components/' + name, 'utf8'), ts.ScriptTarget.Latest, true)
  function visit(node) {
    if (ts.isJsxSelfClosingElement(node) && /^((Optional)?NumberInput|PercentControl)$/.test(node.tagName.getText(file))) {
      const percent = node.tagName.getText(file) === 'PercentControl'
      const attr = Object.fromEntries(node.attributes.properties.filter(ts.isJsxAttribute).map(a => [a.name.getText(file), a.initializer?.getText(file).slice(1,-1)]))
      const target = percent ? attr.value?.match(/(?:^|\()(config)\.(\w+Opacity)\b/) : attr.value?.match(/^(config|style|value)\.(\w+)(?:$| \?\? )/)
      if (!target) return
      const [, owner, key] = target
      const path = owner === 'config' ? key : name === 'MarkerSettings.tsx' ? 'marker.' + key : name === 'LineAppearanceSettings.tsx' ? 'series.' + key : null
      if (!path) return
      const range = {}
      for (const [k,v] of [['minimum',attr.min],['maximum',attr.max]]) if (v && Number.isFinite(Number(v))) range[k] = Number(v) / (percent ? 100 : 1)
      if (!controls.has(path)) controls.set(path, range)
      else if (JSON.stringify(controls.get(path)) !== JSON.stringify(range)) controls.set(path, null)
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
}
await build({ entryPoints: ['src/core/chartRegistry.ts'], bundle: true, platform: 'node', format: 'esm', outfile: 'node_modules/.tmp/mcp-registry.mjs' })
const { chartRegistry } = await import('../node_modules/.tmp/mcp-registry.mjs')
const charts = Object.fromEntries(chartRegistry.map(({ id, label, settings }) => [id, { label, ...settings }]))
const catalog = {}
for (const field of fields) {
  const name = field.name
  const description = ts.displayPartsToString(field.getDocumentationComment(checker))
  const deprecated = field.getJsDocTags().some(tag => tag.name === 'deprecated')
  const schema = describe(propertyType(field), limits[name])
  if (name.endsWith('Opacity') && schema.type === 'number') {
    schema.minimum ??= 0
    schema.maximum ??= 1
  }
  catalog[name] = { schema, ...(description && { description }), ...(deprecated && { deprecated }) }
}
for (const [path, range] of controls) {
  if (!range) continue
  const [scope, member] = path.split('.')
  const targets = !member ? [catalog[path]?.schema] : (scope === 'marker' ? ['seriesStyles','elementStyles'] : ['seriesStyles'])
    .map(key => catalog[key].schema.additionalProperties.properties[member])
  for (const target of targets) {
    if (!target) continue
    for (const schema of target.anyOf ?? [target]) {
      if (!['integer','number'].includes(schema.type)) continue
      if (range.minimum != null) schema.minimum = Math.max(schema.minimum ?? -Infinity, range.minimum)
      if (range.maximum != null) schema.maximum = Math.min(schema.maximum ?? Infinity, range.maximum)
    }
  }
}
const path = 'src/mcp/catalog.generated.json'
const content = JSON.stringify({ catalog, charts }, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if (readFileSync(path, 'utf8') !== content) throw Error('Outdated MCP catalog. Run npm run build:mcp')
} else writeFileSync(path, content)
console.log('MCP: ' + fields.length + ' ChartConfig fields, ' + Object.keys(limits).length + ' explicit project fields')

// Keep the human-readable inventory on the same access rules as the live tool.
await build({ entryPoints: ['src/mcp/settings.ts'], bundle: true, platform: 'node', format: 'esm',
  packages: 'external', outfile: 'node_modules/.tmp/mcp-inventory.mjs' })
const { inventory, createKinds, validateSettings, lookupSettings } = await import('../node_modules/.tmp/mcp-inventory.mjs')
const report = [
  '# Справочник настроек Виииз для MCP', '',
  'Сгенерировано командой `npm run build:mcp`. Поля сгруппированы по разделам редактора.',
  '', 'Количество типов графиков в редакторе — ' + chartRegistry.length + '. Для примера вызовите `list_chart_types` с параметром `kind`. [Формат таблицы и ролей](../MCP.md).',
  '', 'В столбце доступа указано, куда передавать значение. `settings` — в объект настроек, `parameter` — в отдельный аргумент. Поля `editor` относятся к другим режимам редактора, `internal` используются внутри приложения, `deprecated` оставлены для старых проектов.',
  '', 'Полные вложенные схемы, ограничения и примеры доступны через `get_chart_settings` с параметром `keys`. Значения по умолчанию взяты из базового редактора до применения данных и параметров MCP. Прочерк означает отсутствие базового значения.',
  '', '## Охват', '',
]
for (const access of ['settings','parameter','editor','internal','deprecated']) {
  report.push('- ' + access + ' — ' + inventory.filter(x => x.access === access).length)
}
report.push('', '## Типы графиков и роли столбцов', '',
  'В формате `table` передайте привязки через `roles`. Для `y`, `left` и `right` нужны массивы названий. При использовании `series` выберите один показатель Y.',
  '', '| График | kind | Обязательные роли | Дополнительные роли | Максимум Y |', '|---|---|---|---|---|')
for (const kind of createKinds.options) {
  const { label, roles } = lookupSettings({ kind }).chart
  report.push('| ' + [label, kind, roles.required.join(', '), roles.optional.join(', ') || '—', roles.maxY ?? '—'].join(' | ') + ' |')
}
function summary(schema) {
  if (schema.enum) return schema.enum.join(', ')
  if (schema.anyOf) return schema.anyOf.map(summary).join(' / ')
  if ('const' in schema) return String(schema.const)
  if (schema.$ref) return 'ChartConfig'
  if (schema.items) return 'массив (' + summary(schema.items) + ')'
  const constraints = ['minimum','maximum','exclusiveMinimum','exclusiveMaximum','minLength','maxLength'].filter(k => k in schema)
  return [schema.type, ...constraints.map(k => k + ' ' + schema[k])].join(' ')
}
for (const group of new Set(inventory.map(x => x.group))) {
  report.push('', '## ' + group, '', '| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |', '|---|---|---|---|---|')
  for (const item of inventory.filter(x => x.group === group)) {
    const { key, description, access, schema, parameter, editorDefault, example } = item
    const scope = access === 'settings' && item.createKinds.length < createKinds.options.length ? ' (' + item.createKinds.join(', ') + ')' : ''
    if (access === 'settings') {
      for (const value of [editorDefault, example]) if (value !== undefined) validateSettings({ [key]: value }, item.createKinds[0])
    }
    const row = [key, description, access + (parameter ? ' → ' + parameter : scope), summary(schema), JSON.stringify(editorDefault) ?? '—']
    report.push('| ' + row.map(s => s.replaceAll('|', '\\|').replaceAll('\n', ' ')).join(' | ') + ' |')
  }
}
const docPath = 'docs/mcp-settings.md'
const markdown = report.join('\n') + '\n'
if (process.argv.includes('--check')) {
  if (readFileSync(docPath, 'utf8') !== markdown) throw Error('Outdated MCP inventory. Run npm run build:mcp')
} else {
  mkdirSync('docs', { recursive: true })
  writeFileSync(docPath, markdown)
}
