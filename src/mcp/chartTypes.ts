import { chartRegistry, getChartPlugin } from '../core/chartRegistry'
import { isDistributionChart, isPairedComparisonChart, isScatterChart } from '../core/chartKinds'
import type { ChartKind } from '../core/types'
import { isMapChart, mapPresetForKind } from '../features/chart-types/map/catalog'
import { roleDescriptions, roleSpec, type Roles, type TableInput } from './roles'

export function chartExample(kind: ChartKind) {
  const title = getChartPlugin(kind).label
  function example(roles: Roles, columns: TableInput['columns'], rows: TableInput['rows']) {
    return { kind, title, roles, table: { columns, rows } }
  }
  const text = (name: string) => ({ name, type: 'text' as const })
  const number = (name: string) => ({ name, type: 'number' as const })
  const date = { name: 'Дата', type: 'date' as const }
  const y = ['Значение']
  const xy = { x: 'Категория', y }
  const basic = [text(xy.x), number(y[0])]
  if (isMapChart(kind)) {
    const regions = { russia: ['Москва','Санкт-Петербург'], usa: ['California','Texas'], europe: ['France','Germany'], world: ['Brazil','Japan'] }[mapPresetForKind(kind)]
    return example({ x: 'Регион', y }, [text('Регион'), number(y[0])], regions.map((r,i) => [r, 12 + i * 6]))
  }
  if (isDistributionChart(kind)) return example({ y, group: 'Группа' }, [text('Группа'), number(y[0])],
    [1,3,7,2,4,5,7,9,13,11,7,8].map((v,i) => [i < 6 ? 'А' : 'Б', v]))
  if (isScatterChart(kind)) return example({ x: 'X', y, color: 'Группа', label: 'Город',
    ...(kind === 'bubble' && { size: 'Размер' }), ...(kind === 'connected-scatter' && { order: 'Порядок' }) },
    [number('X'), number(y[0]), text('Город'), text('Группа'), number('Размер'), number('Порядок')],
    [[1,6,'Омск','А',12,1],[2,4,'Томск','А',7,2],[5,7,'Уфа','Б',16,3],[6,9,'Пермь','Б',10,4]])
  if (kind === 'sankey') return example({ x: 'Откуда', target: 'Куда', y }, [text('Откуда'), text('Куда'), number(y[0])],
    [['Выручка','Затраты',70],['Выручка','Прибыль',30]])
  if (kind === 'treemap') return example({ ...xy, subcategory: 'Товар' }, [...basic, text('Товар')], [['А',12,'Чай'],['А',8,'Кофе'],['Б',10,'Сок']])
  if (kind === 'calendar-heatmap' || kind === 'seasonal-line') return example({ x: 'Дата', y }, [date,number(y[0])],
    [['2023-01-01',4],['2023-02-01',6],['2024-01-01',7],['2024-02-01',5]])
  if (kind === 'confidence-line') return example({ x: 'Дата', intervals: [{ main: y[0], lower: 'Мин', upper: 'Макс' }] },
    [date,number(y[0]),number('Мин'),number('Макс')], [['2024-01-01',8,6,9],['2024-02-01',11,8,13]])
  if (kind === 'range-line' || kind === 'step-range-line') return example({ x: 'Дата', lower: 'Мин', upper: 'Макс' },
    [date,number('Мин'),number('Макс')], [['2024-01-01',6,9],['2024-02-01',8,13]])
  if (kind === 'marimekko-absolute') return example({ x: xy.x, y: ['А','Б'], width: 'Объём' },
    [text(xy.x), number('А'), number('Б'), number('Объём')], [['Север',4,8,12],['Юг',11,9,20]])
  if (roleSpec(kind).maxY === 1) return example(xy, basic, [['А',10],['Б',15],['В',25]])
  const roles = kind === 'butterfly' || kind === 'dual-axis' ? { left: ['А'], right: ['Б'] } :
    isPairedComparisonChart(kind) ? { start: 'А', end: 'Б' } : { y: ['А','Б'] }
  const count = kind.startsWith('moving-average') ? 15 : 3
  return example({ x: 'Год', ...roles }, [{ name: 'Год', type: 'year' }, number('А'),number('Б')],
    Array.from({ length: count }, (_, i) => [2025 - count + i, 10 + i * 3, 14 - i % 4]))
}

export function listChartTypes(kind?: ChartKind) {
  if (!kind) return chartRegistry.map(({ id, label, category }) => ({ kind: id, label, category }))
  const plugin = getChartPlugin(kind)
  const spec = roleSpec(kind)
  return { kind, label: plugin.label, ...spec, capabilities: plugin.capabilities,
    roles: Object.fromEntries([...spec.required, ...spec.optional].map(key => [key, roleDescriptions[key]])),
    example: chartExample(kind) }
}
