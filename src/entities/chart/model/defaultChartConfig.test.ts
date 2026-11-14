import { describe, expect, it } from 'vitest'
import { createDefaultChartConfig } from './defaultChartConfig'

describe('createDefaultChartConfig', () => {
  it('keeps bars and areas opaque and restores the other fill defaults', () => {
    expect(createDefaultChartConfig()).toMatchObject({ barFillOpacity: 1, areaFillOpacity: 1, intervalFillOpacity: .18, distributionDensityFillOpacity: .2, scatterTrendBandOpacity: .12, scatterOpacity: .78, distributionPointOpacity: .4 })
  })

  it('returns an independent configuration', () => {
    const first = createDefaultChartConfig()
    const second = createDefaultChartConfig()
    first.palette?.push('#000000')
    first.paletteGradientColors![0] = '#000000'
    expect(second.palette).not.toContain('#000000')
    expect(second.paletteGradientColors).toEqual(['#3b4cc0', '#b40426'])
    expect(second.kind).toBe('bar')
    expect(second).toMatchObject({ showXAxisTitle: false, showYAxisTitle: false })
    expect(second).toMatchObject({
      barValueLabelAbsorption: false,
      valueLabelHideOverlap: false,
      barValueLabelInsidePosition: 'end',
      barValueLabelOutsidePosition: 'end',
      barValueLabelAbsorptionPadding: 10,
      barCategorySort: 'none',
      barCategorySortSeries: '',
      slopeShowChange: false,
      slopeChangeFormat: 'absolute',
      slopeChangePosition: 'middle',
      slopeChangePercentDecimals: 0,
      slopeColorByChange: false,
      slopeIncreaseColor: '#168a72',
      slopeDecreaseColor: '#db5a5a',
      slopeNeutralColor: '#777580',
      treemapShowLeafValues: false,
      treemapGroupText: { size: 16 },
      treemapLeafText: { size: 14, weight: 400 },
      treemapHiddenCategories: [],
      treemapValueFormat: 'absolute',
    })
  })
})
