import type { ChartConfig } from '../../../core/types'
import { DEFAULT_COMPOSITION_SPACING } from '../../../entities/chart/model/defaults'
import type { Rect } from '../../chart-layout/geometry'

const marginDefaults = {
  canvasMarginTop: DEFAULT_COMPOSITION_SPACING.canvasInsets.top,
  canvasMarginRight: DEFAULT_COMPOSITION_SPACING.canvasInsets.right,
  canvasMarginBottom: DEFAULT_COMPOSITION_SPACING.canvasInsets.bottom,
  canvasMarginLeft: DEFAULT_COMPOSITION_SPACING.canvasInsets.left,
}
export const gapDefaults = {
  titleSubtitleGap: DEFAULT_COMPOSITION_SPACING.titleSubtitle,
  headerPlotGap: DEFAULT_COMPOSITION_SPACING.headerPlot,
  headerLegendGap: DEFAULT_COMPOSITION_SPACING.headerLegend,
  legendPlotGap: DEFAULT_COMPOSITION_SPACING.legendPlot,
  plotFooterGap: DEFAULT_COMPOSITION_SPACING.plotFooter,
  noteSourceGap: DEFAULT_COMPOSITION_SPACING.noteSource,
  xAxisTitleGap: DEFAULT_COMPOSITION_SPACING.xAxisLabelTitle,
  yAxisTitleGap: DEFAULT_COMPOSITION_SPACING.yAxisLabelTitle,
  xAxisLabelGap: DEFAULT_COMPOSITION_SPACING.axisTickLabel,
  yAxisLabelGap: DEFAULT_COMPOSITION_SPACING.axisTickLabel,
} satisfies Partial<ChartConfig>
export const spacingDefaults = { ...marginDefaults, ...gapDefaults }
export type SpacingKey = keyof typeof spacingDefaults
export type SpacingGeometry = {
  plot: Rect
  titleBottom: number
  headerBottom: number
  footerTop: number
  sourceTop: number
  horizontalTitleInnerEdge: number
  verticalTitleInnerEdge: number
  horizontalLabelOffset: number
  verticalLabelOffset: number
}
