import russia from './data/russia.json' with { type: 'json' }
import usa from './data/usa.json' with { type: 'json' }
import europe from './data/europe.json' with { type: 'json' }
import world from './data/world.json' with { type: 'json' }
import { isTileMapChart, matchMapRows, mapPresetForKind, mapRegions } from './catalog'
import { tileGeometry, tileGrid } from './tiles'
import type { ChartConfig, DataTable } from '../../../core/types'
import { chartDocumentFromLegacy } from '../../../entities/chart/model/legacyChartConfigAdapter'
import { aggregateDatumId, markElementId, seriesId } from '../../../entities/chart/model/ChartElement'
import type { NativeMapChartScene, MapRegionScene } from '../../../entities/chart/model/ChartScene'
import { compileNativeHeatmapScene, heatmapColorScale } from '../heatmap/compiler'
import { aggregateColorValue, createColorEncoding, validateColorEncoding } from '../../../core/colorEncoding'
import { numericColorDomain, numericColorSettings } from '../../../core/numericColorScale'

function mapRowGroups(matches: ReturnType<typeof matchMapRows>['matched']) {
  const groups = new Map<string, DataTable['rows']>()
  for (const { row, region } of matches) {
    const rows = groups.get(region!.id) ?? []
    rows.push(row)
    groups.set(region!.id, rows)
  }
  return groups
}

function regionalValues(groups: Map<string, DataTable['rows']>, config: ChartConfig) {
  return [...groups.values()].flatMap((rows) => {
    const value = aggregateColorValue(rows, config.colorEncoding?.field ?? config.yField, config.aggregation)
    return value != null && Number.isFinite(value) ? [value] : []
  })
}

function regionalColorDomain(config: ChartConfig, groups: Map<string, DataTable['rows']>) {
  const scale = numericColorSettings(config)
  if (!scale) return undefined
  const values = regionalValues(groups, config)
  if (!scale.legacy) return numericColorDomain(scale, values)
  const min = values.reduce((result, value) => Math.min(result, value), Infinity)
  const max = values.reduce((result, value) => Math.max(result, value), -Infinity)
  const legacy = heatmapColorScale({ ...config, heatmapScaleMode: scale.legacy, heatmapScaleMin: scale.min, heatmapScaleMax: scale.max }, { min, max, missing: false }).domain
  return numericColorDomain({ mode: scale.mode }, values, legacy)
}

export function editableMapColorConfig(config: ChartConfig): ChartConfig {
  if (config.colorEncoding) return config
  const legacy = config.heatmapScaleMode ?? 'diverging'
  const palette = [config.heatmapLowColor ?? '#2c6aa8', ...(legacy === 'sequential' ? [] : [config.heatmapMidColor ?? '#f5f5f2']), config.heatmapHighColor ?? '#c83e4d']
  return {
    ...config, palette, paletteName: 'custom', paletteOriginal: undefined, paletteReversed: false, color: palette[0],
    showLegend: config.heatmapShowScale ?? true, legendPosition: config.heatmapScalePosition ?? 'right',
    colorEncoding: {
      mode: 'bins', mapTransition: 'smooth', missingColor: config.heatmapMissingColor, missingLabel: config.heatmapMissingLabel ?? '—',
      numericScale: { mode: legacy === 'logarithmic' ? 'symlog' : 'linear', min: config.heatmapScaleMin, max: config.heatmapScaleMax, count: palette.length, legacy },
    },
  }
}

export function validateMapMapping(table: DataTable, config: ChartConfig) {
  const errors: Array<{ field: string; message: string }> = []
  const preset = mapPresetForKind(config.kind)
  const matches = matchMapRows(table, config.xField, preset).matched
  if (!table.columns.includes(config.xField)) errors.push({ field: 'xField', message: 'Выберите колонку с названиями или кодами территорий.' })
  const colorField = config.colorEncoding?.mode === 'bins' ? config.colorEncoding.field ?? config.yField : config.yField
  if ((!config.colorEncoding || config.colorEncoding.mode === 'bins') && (!table.columns.includes(colorField) || !table.rows.some((row) => typeof row[colorField] === 'number' && Number.isFinite(row[colorField])))) errors.push({ field: 'yField', message: 'Выберите числовой показатель для окраски карты.' })
  errors.push(...validateColorEncoding(table, config))
  if (table.columns.includes(config.xField) && !matches.length) errors.push({ field: 'xField', message: 'Нет строк для отдельных территорий выбранной карты. Используйте названия или коды регионов; общие итоги не окрашивают регионы.' })
  if (config.aggregation === 'none') {
    const ids = matches.flatMap(({ row, region }) => region && typeof row[config.yField] === 'number' && Number.isFinite(row[config.yField]) ? [region.id] : [])
    if (new Set(ids).size < ids.length) errors.push({ field: 'aggregation', message: 'Для повторяющихся территорий выберите способ агрегации.' })
  }
  return { ok: !errors.length, errors }
}

export function compileNativeMapScene(table: DataTable, config: ChartConfig): NativeMapChartScene {
  const preset = mapPresetForKind(config.kind)
  const tiled = isTileMapChart(config.kind)
  const geometry: { width: number; height: number; regions: Record<string, { polygons: number[][][][]; claimedPolygons?: number[][][][]; center: number[]; area: number }> } = tiled ? tileGeometry(preset, config.mapTileGap) : { russia, usa, europe, world }[preset]
  const definitions = mapRegions(preset)
  const matches = matchMapRows(table, config.xField, preset)
  const colorRows = mapRowGroups(matches.matched)
  const matched = matches.matched.map(({ row, region }) => ({ region: region!.id, value: row[config.yField] }))
  // Reuse the heatmap's aggregation, missing colors, overrides-independent domain and scale guide.
  const matrix = compileNativeHeatmapScene({ name: table.name, columns: ['region', 'value'], rows: matched }, { ...config, kind: 'heatmap', xField: 'region', yField: 'value', yFields: ['value'], seriesField: '', missingMode: 'gap', valueMode: 'absolute', xAxisMin: '', xAxisMax: '', categoryOrder: undefined, seriesOrder: undefined, elementStyles: {}, categoryLabelOverrides: {}, showValues: false })
  const colorDomain = regionalColorDomain(config, colorRows)
  const encoding = config.colorEncoding ? createColorEncoding(table, config, 'map', colorDomain) : null
  const cells = new Map(matrix.plot.rows[0]?.cells.map((cell) => [matrix.plot.categories[cell.columnIndex].value, cell]) ?? [])
  const sid = seriesId('map', config.yField)
  const regions: MapRegionScene[] = definitions.map((region) => {
    const cell = cells.get(region.id), datumId = aggregateDatumId(region.id, config.yField), legacyKey = `${config.yField}\u001f${tiled ? 'tilemap' : 'map'}:${preset}:${region.id}`, override = config.elementStyles[legacyKey]
    const shape = geometry.regions[region.id]
    const name = override?.label || region.name, value = cell?.value ?? null
    const encoded = encoding?.resolve(colorRows.get(region.id) ?? [], value)
    const showName = override?.showName ?? config.mapShowNames ?? tiled
    const showValue = override?.showValue ?? (config.showValues || (override?.showLabel === true && !showName))
    const labelText = (showName || showValue || override?.showLabel === true) ? override?.label || [showName ? config.mapLabelFormat === 'name' ? name : tiled ? tileGrid(preset)[region.id].label : region.id.replace(/^(RU|US)-/, '') : '', showValue ? cell?.displayValue ?? config.heatmapMissingLabel ?? '—' : ''].filter(Boolean).join('\n') : ''
    return { id: markElementId(sid, datumId), datumId, seriesId: sid, legacyKey, regionId: region.id, name: region.name, value, displayCategory: region.name, displayValue: cell?.displayValue ?? config.heatmapMissingLabel ?? 'Нет данных', displayLabel: name, color: override?.color ?? encoded?.color ?? cell?.color ?? config.heatmapMissingColor ?? '#e8e7eb', colorLabel: encoded?.label, colorPattern: override?.color ? undefined : encoded?.pattern, disputed: region.disputed, polygons: shape.polygons, claimedPolygons: shape.claimedPolygons, center: shape.center as [number, number], area: shape.area, label: { visible: override?.showLabel !== false && Boolean(labelText), explicit: override?.showLabel === true || override?.showName === true || override?.showValue === true, text: labelText, style: override?.valueText ?? config.valueText } }
  })
  return { document: chartDocumentFromLegacy(table, config), compatibilityConfig: config, frameElements: matrix.frameElements, guides: encoding ? [encoding.legend()] : matrix.guides, elements: regions.map((region) => ({ id: region.id, role: 'mark', coordinateSpace: 'data', selectable: true, seriesId: sid, datumId: region.datumId, legacyKey: region.legacyKey })), plot: { kind: 'map', preset, regions, width: geometry.width, height: geometry.height, unmatched: matches.unmatched, colorDomain: matrix.plot.colorDomain } }
}
