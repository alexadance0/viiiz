import { describe, expect, it } from 'vitest'
import { distributionDensity, sampledDensityAt, sampleGaussianDensity } from './density'

describe('distributionDensity', () => {
  it.each([[[5]], [[2, 2, 2]], [[-4, 0, 9]], [[1e12, 1e12 + 1]], [[1, 1 + 1e-12]]])('creates a finite immutable 81-sample profile for %j', (values) => {
    const source = [...values], profile = distributionDensity(values, .14, Math.max(1e-9, Math.max(...values) - Math.min(...values)), { q1: values[0], median: values[0], q3: values.at(-1)! })
    expect(profile.samples).toHaveLength(81)
    expect(profile.samples[0].density).toBe(0)
    expect(profile.samples.at(-1)?.density).toBe(0)
    expect(profile.samples.every((sample) => Number.isFinite(sample.density) && Number.isFinite(sample.relativeDensity))).toBe(true)
    expect(profile.bandwidth).toBeGreaterThan(0)
    expect(values).toEqual(source)
  })

  it.each([.04, .14, .5])('uses the configured bandwidth ratio %s and aligns statistics with the drawn curve', (ratio) => {
    const profile = distributionDensity([0, 1000], ratio, 1000, { q1: 250, median: 500, q3: 750 })
    expect(profile.bandwidth).toBe(1000 * ratio)
    expect(profile.minimum).toBe(-profile.bandwidth * 4)
    expect(profile.peak).toBeLessThan(1)
    expect(Math.max(...profile.samples.map((sample) => sample.relativeDensity))).toBe(1)
    expect(profile.statisticDensity.median).toBeCloseTo(sampledDensityAt(profile.samples, 500) / profile.peak)
  })

  it('keeps narrow peaks on a shared axis and integrates to approximately one', () => {
    const profile = sampleGaussianDensity([17.123, 17.123], .14, 1000, 121)
    const expectedPeak = 1 / Math.sqrt(2 * Math.PI)
    expect(sampledDensityAt(profile.samples, 17.123)).toBeCloseTo(expectedPeak, 8)
    expect(profile.samples[1].density / expectedPeak).toBeLessThan(.001)
    const area = profile.samples.slice(1).reduce((sum, point, index) => {
      const previous = profile.samples[index]
      return sum + (point.density + previous.density) / 2 * (point.value - previous.value)
    }, 0)
    expect(area).toBeCloseTo(1, 3)
  })
})
