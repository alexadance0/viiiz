import { describe, expect, it } from 'vitest'
import { wrapChartTitle, wrapMeasuredText } from './textMetrics'

describe('measured text wrapping', () => {
  it('moves whole words to a new line when they fit individually', () => {
    const wrapped = wrapMeasuredText('Подробное примечание к ряду', 10, 90, 'Arial')
    expect(wrapped.lines).toBeGreaterThan(1)
    expect(wrapped.text.replaceAll('\n', ' ')).toBe('Подробное примечание к ряду')
    expect(wrapped.text.split('\n')).not.toContain('Подробно')
  })

  it('splits only a token that cannot fit on an empty line', () => {
    const wrapped = wrapMeasuredText('обычное сверхдлинноесловобезпробелов', 10, 70, 'Arial')
    expect(wrapped.text.split('\n')[0]).toBe('обычное')
    expect(wrapped.lines).toBeGreaterThan(2)
  })
  it('keeps category words intact even if a word exceeds the wrapping slot', () => {
    expect(wrapMeasuredText('Великобритания', 18, 30, 'Arial', 400, false).text).toBe('Великобритания')
    expect(wrapMeasuredText('Тюменская область', 18, 105, 'Arial', 400, false).text).toBe('Тюменская\nобласть')
  })

})

it('balances headings without splitting units or editing manual breaks', () => {
  const title = wrapChartTitle('Объём продаж вырос в 2,5 раза', 10, 145, 'Arial', 600)
  expect(title.text).toContain('2,5\u00a0раза')
  expect(title.lines).toBe(2)
  expect(wrapChartTitle('Первая\nВторая', 10, 145, 'Arial', 600).text).toBe('Первая\nВторая')
})
