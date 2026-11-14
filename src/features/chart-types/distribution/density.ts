import type { DistributionDensityProfile } from '../../../entities/chart/model/ChartScene'

interface DensityPoint { value: number; density: number }

export function sampleGaussianDensity(values: readonly number[], bandwidthRatio: number, globalSpan: number, sampleCount: number) {
  let min = values[0] ?? 0, max = min
  for (const value of values) {
    min = Math.min(min, value)
    max = Math.max(max, value)
  }
  const bandwidth = Math.max((max - min) * bandwidthRatio, Math.max(globalSpan, 1e-9) / 1000)
  const minimum = min - 4 * bandwidth
  const maximum = max + 4 * bandwidth
  const normalizer = Math.max(1, values.length) * bandwidth * Math.sqrt(2 * Math.PI)
  const samples = Array.from({ length: sampleCount }, (_, index): DensityPoint => {
    const value = minimum + (maximum - minimum) * index / (sampleCount - 1)
    // Close the filled shape where the remaining Gaussian tails are negligible.
    if (index === 0 || index === sampleCount - 1) return { value, density: 0 }
    const density = values.reduce((sum, current) => sum + Math.exp(-.5 * ((value - current) / bandwidth) ** 2), 0) / normalizer
    return { value, density }
  })
  return { bandwidth, minimum, maximum, samples }
}

export function sampledDensityAt(samples: readonly DensityPoint[], value: number): number {
  const first = samples[0], last = samples.at(-1)
  if (!first || !last || value <= first.value || value >= last.value) return 0
  const index = Math.floor((value - first.value) / (last.value - first.value) * (samples.length - 1))
  const left = samples[index], right = samples[index + 1]
  if (!right || right.value === left.value) return left.density
  const fraction = Math.max(0, Math.min(1, (value - left.value) / (right.value - left.value)))
  return left.density + (right.density - left.density) * fraction
}

export function distributionDensity(values: readonly number[], bandwidthRatio: number, globalRawSpan: number, statistics: { q1: number; median: number; q3: number }): DistributionDensityProfile {
  const profile = sampleGaussianDensity(values, bandwidthRatio, globalRawSpan, 81)
  const peak = Math.max(...profile.samples.map(({ density }) => density))
  const divisor = peak || 1
  const relativeAt = (value: number) => sampledDensityAt(profile.samples, value) / divisor
  return {
    ...profile,
    peak,
    samples: profile.samples.map((sample) => ({ ...sample, relativeDensity: sample.density / divisor })),
    statisticDensity: { q1: relativeAt(statistics.q1), median: relativeAt(statistics.median), q3: relativeAt(statistics.q3) },
  }
}
