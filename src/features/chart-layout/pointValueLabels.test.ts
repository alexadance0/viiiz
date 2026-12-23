import { expect, it } from 'vitest'
import { layoutPointValueLabels, type PointLabelCandidate } from './pointValueLabels'
import { createDefaultChartConfig } from '../../entities/chart/model/defaultChartConfig'

const candidate = (patch: Partial<PointLabelCandidate>): PointLabelCandidate => ({ id: 'point', x: 100, y: 100, text: '42', style: createDefaultChartConfig().valueText, visible: true, position: 'auto', radius: 4, ...patch })
const plot = { x: 0, y: 0, width: 200, height: 200 }
it('places peaks above and valleys below their lines', () => {
  expect(layoutPointValueLabels([candidate({ previousY: 140, nextY: 150 })], [], plot, true).get('point')?.position).toBe('top')
  expect(layoutPointValueLabels([candidate({ previousY: 40, nextY: 50 })], [], plot, true).get('point')?.position).toBe('bottom')
})
it('avoids crossing another line and keeps edge labels in the plot', () => {
  expect(layoutPointValueLabels([candidate({})], [[{ x: 0, y: 80 }, { x: 200, y: 80 }]], plot, true).get('point')?.position).toBe('bottom')
  expect(layoutPointValueLabels([candidate({ x: 1, y: 1 })], [], plot, true).get('point')).toMatchObject({ position: 'bottom', visible: false })
  expect(layoutPointValueLabels([candidate({ x: 1, y: 100 })], [], plot, true).get('point')).toMatchObject({ position: 'right', visible: true })
})
it('respects a manually chosen position even where automatic labels would be hidden', () => {
  expect(layoutPointValueLabels([candidate({ x: 1, y: 1, position: 'top' })], [], plot, true).get('point')).toMatchObject({ position: 'top', visible: true })
})
it('reserves annotation space before placing automatic labels', () => {
  expect(layoutPointValueLabels([candidate({})], [], plot, true, [{ x: 60, y: 40, width: 80, height: 50 }]).get('point')).toMatchObject({ position: 'bottom', visible: true })
})

it('keeps a peak label above the marker when the single line fits', () => {
  const peak = candidate({ y: 29, previousY: 100, nextY: 120, text: '81 млн', forced: true })
  expect(layoutPointValueLabels([peak], [], plot, true).get('point')).toMatchObject({position: 'top', visible: true})
})
