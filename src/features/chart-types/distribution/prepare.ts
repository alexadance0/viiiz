import { sourceFieldLabel } from '../../../core/dataSources'
import { formatChartNumber } from '../../../core/numberFormat'
import { getSeriesColor } from '../../../core/seriesColor'
import type { ChartConfig, DataTable } from '../../../core/types'
import { markElementId, rawDatumId, seriesId } from '../../../entities/chart/model/ChartElement'
import type { DistributionGroupId, DistributionGroupScene, DistributionLaneId, DistributionLaneScene, DistributionMarkerStyle, DistributionObservationScene } from '../../../entities/chart/model/ChartScene'
import { distributionStatistics } from './statistics'

const groupId = (value: string) => `distribution-group:${encodeURIComponent(value)}` as DistributionGroupId
const laneId = (value: string) => `distribution-lane:${encodeURIComponent(value)}` as DistributionLaneId
const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
export const legacyDistributionElementKey = (series: string, category: unknown) => `${series}\u001f${category instanceof Date ? category.toISOString() : `${typeof category}:${String(category)}`}`
export const distributionGroupElementKey = (group: { sourceSeriesName: string; id: string }) => legacyDistributionElementKey(group.sourceSeriesName, `group:${group.id}`)

export interface PreparedDistributionData { selectedFields: string[]; groupField?: string; categories: Array<string | null>; lanes: DistributionLaneScene[]; groups: DistributionGroupScene[]; laneLabels: string[]; layoutMode: 'measures' | 'categories'; rawMinimum: number; rawMaximum: number; rawSpan: number }

export function prepareDistributionGroups(table: DataTable, config: ChartConfig): PreparedDistributionData {
  const fieldOrder = new Map((config.seriesOrder ?? []).map((field, index) => [field, index]))
  const fields = config.yFields.filter((field) => table.rows.some((row) => typeof row[field] === 'number' && Number.isFinite(row[field])))
  const selectedFields = [...(fields.length ? fields : [config.yField])].filter(Boolean).sort((a, b) => (fieldOrder.get(a) ?? Number.MAX_SAFE_INTEGER) - (fieldOrder.get(b) ?? Number.MAX_SAFE_INTEGER))
  const groupField = config.distributionGroupField, discovered = groupField ? [...new Set(table.rows.flatMap((row) => selectedFields.some((field) => typeof row[field] === 'number' && Number.isFinite(row[field])) ? [String(row[groupField] ?? 'Без категории')] : []))] : []
  const configured = config.distributionCategoryOrder ?? [], ordered = [...configured.filter((item) => discovered.includes(item)), ...discovered.filter((item) => !configured.includes(item))], visible = ordered.filter((item) => config.distributionCategoryStyles?.[item]?.visible !== false)
  const categories: Array<string | null> = groupField ? (visible.length ? visible : ordered.slice(0, 1)) : [null], categoryLabel = (category: string | null) => category == null ? '' : config.distributionCategoryStyles?.[category]?.label?.trim() || category
  const layoutMode = groupField ? config.distributionLayoutMode ?? 'measures' : 'measures', sourceKeys = layoutMode === 'measures' ? selectedFields : categories.map(String), overrideAxis = (config.distributionOrientation ?? 'horizontal') === 'horizontal' ? 'y' : 'x'
  const laneLabels = sourceKeys.map((key, index) => config.categoryLabelOverrides?.[overrideAxis]?.[key] ?? (layoutMode === 'measures' ? sourceFieldLabel(table, key) : categoryLabel(categories[index])))
  const lanes = sourceKeys.map((sourceKey, index): DistributionLaneScene => ({ id: laneId(`${layoutMode}:${sourceKey}`), index, sourceKey, label: laneLabels[index], groupIds: [] }))
  const pointSize = config.distributionPointSize ?? 9, pointOpacity = clamp01(config.distributionPointOpacity ?? .4), defaultLabelPosition = config.distributionLabelPosition ?? ((config.distributionOrientation ?? 'horizontal') === 'horizontal' ? 'right' : 'top')
  const groups = selectedFields.flatMap((field, fieldIndex) => categories.flatMap((category, categoryIndex) => {
    const name = layoutMode === 'measures' ? groupField ? categoryLabel(category) : field : field, id = groupId(`${field}\u001f${category == null ? 'none' : `string:${category}`}`), sourceCategoryIndex = category == null ? 0 : discovered.indexOf(category), categoryColor = category == null ? undefined : config.distributionCategoryStyles?.[category]?.color
    const color = config.elementStyles[distributionGroupElementKey({ sourceSeriesName: name, id })]?.color
      ?? (layoutMode === 'measures' && groupField
        ? categoryColor ?? getSeriesColor(config, String(category), sourceCategoryIndex)
        : (config.kind === 'ridgeline' ? categoryColor : undefined) ?? getSeriesColor(config, field, fieldIndex))
    const fieldLabel = sourceFieldLabel(table, field)
    const labelStyle = config.seriesStyles[name]
    const labelField = labelStyle?.distributionLabelField ?? config.distributionLabelField
    const observations = table.rows.flatMap((row, sourceRowIndex): DistributionObservationScene[] => { const value = row[field]; if ((groupField && String(row[groupField] ?? 'Без категории') !== category) || typeof value !== 'number' || !Number.isFinite(value)) return []; const datumId = rawDatumId(sourceRowIndex, field), legacyKey = legacyDistributionElementKey(name, `row:${sourceRowIndex}:${field}`), override = config.elementStyles[legacyKey], displayLabel = labelField ? String(row[labelField] ?? '') : formatChartNumber(value, config), rain = config.kind === 'raincloud', marker: DistributionMarkerStyle = { shape: override?.markerShape ?? 'circle', size: override?.markerSize ?? pointSize, fill: override?.markerFill ?? override?.color ?? color, stroke: override?.markerBorder ?? override?.color ?? color, strokeWidth: override?.markerBorderWidth ?? (rain ? 1.25 : 0), opacity: clamp01(override?.fillOpacity ?? pointOpacity) }; return [{ id: markElementId(seriesId(`distribution:${field}`, category ?? ''), datumId), datumId, groupId: id, legacyKey, value, sourceRowIndex, sourceField: field, displayValue: formatChartNumber(value, config), displayLabel, displayCategory: displayLabel || (groupField ? categoryLabel(category) : fieldLabel), marker, label: { visible: override?.showLabel ?? ((config.distributionShowLabels ?? false) && labelStyle?.showValueLabels !== false), text: override?.label || displayLabel, position: override?.labelPosition ?? labelStyle?.distributionLabelPosition ?? defaultLabelPosition, style: { ...config.valueText, ...labelStyle?.valueText, ...((labelStyle?.valueLabelColorBySeries ?? config.valueLabelColorBySeries) ? { color } : {}), ...override?.valueText } } }] }).sort((a, b) => a.value - b.value)
    const laneIndex = layoutMode === 'measures' ? fieldIndex : categoryIndex, group: DistributionGroupScene = { id, field, categoryKey: category ?? undefined, categoryLabel: category == null ? undefined : categoryLabel(category), sourceSeriesName: name, seriesKey: layoutMode === 'measures' ? String(category ?? field) : field, displayName: groupField ? `${categoryLabel(category)} · ${fieldLabel}` : fieldLabel, color, laneId: lanes[laneIndex].id, subgroupIndex: layoutMode === 'measures' ? categoryIndex : fieldIndex, subgroupCount: layoutMode === 'measures' ? categories.length : selectedFields.length, observations, summary: distributionStatistics(observations) }
    return observations.length ? [group] : []
  }))
  const values = groups.flatMap((group) => group.observations.map(({ value }) => value)), rawMinimum = Math.min(...values), rawMaximum = Math.max(...values)
  return { selectedFields, groupField, categories, lanes, groups, laneLabels, layoutMode, rawMinimum, rawMaximum, rawSpan: Math.max(1e-9, rawMaximum - rawMinimum) }
}
