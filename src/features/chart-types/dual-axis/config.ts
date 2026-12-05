import { DUAL_AXIS_SETTING_KEYS, type ChartConfig, type DualAxisConfig, type DualAxisGroup, type DualAxisSide } from '../../../core/types'

export function dualAxisSettings(config: ChartConfig): DualAxisConfig {
  const stored = config.dualAxis
  return stored ? { ...stored, axisTitlePosition: stored.axisTitlePosition ?? 'top', legendLayout: stored.legendLayout ?? 'split', legendLabels: stored.legendLabels ?? (stored.legendSideLabels ? 'groups' : 'none') } : {
    left: { type: 'bar', stacking: 'none', interpolation: 'linear' },
    right: { type: 'line', stacking: 'none', interpolation: 'linear' },
    axisTitlePosition: 'top', tickAlignment: 'independent', gridSide: 'left', matchColors: false, legendSideLabels: true, legendLayout: 'split', legendLabels: 'groups',
  }
}
export const dualAxisSide = (config: ChartConfig, name: string, names: string[]) => config.seriesStyles[name]?.dualAxisSide ?? (name === names[0] ? 'left' : 'right')

export function dualAxisLayerKind(group: DualAxisGroup): ChartConfig['kind'] {
  if (group.type === 'line') return group.interpolation === 'spline' ? 'spline' : group.interpolation === 'step' ? 'step-line' : 'line'
  if (group.type === 'bar') return group.stacking === 'normalized' ? 'normalized-stacked-bar' : group.stacking === 'stacked' ? 'stacked-bar' : 'bar'
  return group.stacking === 'normalized' ? 'normalized-stacked-area' : group.stacking === 'stacked' ? 'stacked-area' : 'area'
}
export function dualAxisLayerConfig(config: ChartConfig, side: DualAxisSide): ChartConfig {
  const settings = dualAxisSettings(config), group = settings[side]
  const independent = settings.tickAlignment === 'independent'
  const normalized = group.type !== 'line' && group.stacking === 'normalized'
  return { ...config, ...group.axis, ...(normalized ? { yAxisMin: null, yAxisMax: null, yAxisStep: null } : {}), valueAxisLabelPlacement: group.axis?.valueAxisLabelPlacement ?? config.valueAxisLabelPlacement, kind: dualAxisLayerKind(group), yAxisPosition: side, yAxisScaleType: group.type === 'line' ? group.axis?.yAxisScaleType ?? 'linear' : 'linear', stepPosition: group.stepPosition ?? config.stepPosition, barOrientation: 'vertical', barValueLabelAbsorption: false, colorEncoding: undefined, valueMode: 'absolute', showYTicks: independent || (group.axis?.showYTicks ?? config.showYTicks), tickLength: independent ? Math.max(1, config.tickLength) : config.tickLength, valueLabelPosition: group.type !== 'bar' && config.valueLabelPosition?.startsWith('inside-') ? 'top' : config.valueLabelPosition, showZeroLine: config.showZeroLine && settings.gridSide === side, showHorizontalGrid: !independent && config.showHorizontalGrid && settings.gridSide === side }
}
export function updateDualAxisOverrides(config: ChartConfig, side: DualAxisSide, next: ChartConfig): ChartConfig {
  const settings = dualAxisSettings(config), previous = dualAxisLayerConfig(config, side)
  const changed = Object.fromEntries(DUAL_AXIS_SETTING_KEYS.filter((key) => next[key] !== previous[key]).map((key) => [key, next[key]]))
  return { ...config, dualAxis: { ...settings, [side]: { ...settings[side], axis: { ...settings[side].axis, ...changed } } } }
}
export function swapDualAxes(config: ChartConfig, names: string[]): ChartConfig {
  const settings = dualAxisSettings(config)
  return { ...config, dualAxis: { ...settings, left: settings.right, right: settings.left, gridSide: settings.gridSide === 'left' ? 'right' : 'left' }, seriesStyles: { ...config.seriesStyles, ...Object.fromEntries(names.map((name) => [name, { ...config.seriesStyles[name], dualAxisSide: dualAxisSide(config, name, names) === 'left' ? 'right' : 'left' }])) } }
}
