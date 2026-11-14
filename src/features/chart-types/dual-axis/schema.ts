import { z } from 'zod'

const text = z.string().max(10000), numeric = z.number().finite()
const textStyle = z.object({ fontFamily: text, size: numeric.min(1).max(500), color: text, weight: numeric.min(1).max(1000), italic: z.boolean(), lineHeight: numeric.min(1).max(500), align: z.enum(['left', 'center', 'right']) })
const axis = z.object({
  valueAxisLabelPlacement: z.enum(['outside', 'above-grid']).optional(),
  yAxisScaleType: z.enum(['linear', 'log']).optional(),
  yAxisMin: numeric.nullable().optional(), yAxisMax: numeric.nullable().optional(), yAxisStep: numeric.positive().nullable().optional(),
  yAxisTitle: text.optional(), showYAxisTitle: z.boolean().optional(), showYAxisLabels: z.boolean().optional(), showYAxisLine: z.boolean().optional(), showYTicks: z.boolean().optional(),
  yAxisTitleText: textStyle.optional(), yAxisLabelText: textStyle.optional(), yAxisTitleGap: numeric.min(0).optional(), yAxisLabelGap: numeric.min(0).optional(),
  numberLocale: z.enum(['ru-RU', 'en-US']).optional(), numberDecimals: numeric.int().min(0).max(20).nullable().optional(), numberOperation: z.enum(['none', 'divide', 'multiply']).optional(), numberFactor: numeric.positive().optional(),
  numberGrouping: z.boolean().optional(), numberZeroLabel: text.optional(), numberPrefix: text.optional(), numberSuffix: text.optional(), yAxisAffixScope: z.enum(['all', 'first', 'last', 'edges']).optional(),
  valueLabelAffixesLinked: z.boolean().optional(), valueLabelPrefix: text.optional(), valueLabelSuffix: text.optional(),
})
const group = z.object({ type: z.enum(['line', 'bar', 'area']), stacking: z.enum(['none', 'stacked', 'normalized']), interpolation: z.enum(['linear', 'spline', 'step']), stepPosition: z.enum(['start', 'end']).optional(), axis: axis.optional() })
export const dualAxisSchema = z.object({ left: group, right: group, tickAlignment: z.enum(['independent', 'aligned']), gridSide: z.enum(['left', 'right']), matchColors: z.boolean(), legendSideLabels: z.boolean(), axisTitlePosition: z.enum(['top', 'side']).optional(), legendLayout: z.enum(['split', 'combined']).optional(), legendLabels: z.enum(['none', 'series', 'groups']).optional() })
