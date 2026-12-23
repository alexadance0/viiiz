import { layoutText, plainTextDocument } from '../features/chart-layout/textLayout'

const style = (size: number, fontFamily: string, weight: number) => ({ fontFamily, size, weight, italic: false, lineHeight: 100, align: 'left' as const, color: '#000000' })
let measurementContext: CanvasRenderingContext2D | null | undefined

export function measureTextWidth(value: string, size: number, fontFamily: string, weight = 400) {
  if (typeof document === 'undefined') return value.length * size * .58
  const context = measurementContext ??= document.createElement('canvas').getContext('2d')
  if (!context) return value.length * size * .58
  context.font = `${weight} ${size}px ${fontFamily}`
  return context.measureText(value).width
}

export function wrapMeasuredText(value: string, size: number, width: number, fontFamily: string, weight = 400, breakWords = true) {
  if (!value) return { text: '', lines: 0 }
  const result = layoutText({ document: plainTextDocument(value, style(size, fontFamily, weight)), maxWidth: width, breakWords })
  return { text: result.lines.join('\n'), lines: result.lines.length }
}

export function measuredTextHeight(value: string, size: number, lineHeightPercent: number, width: number, fontFamily = 'Arial, sans-serif', weight = 400) {
  if (!value) return 0
  return wrapMeasuredText(value, size, width, fontFamily, weight).lines * Math.round(size * lineHeightPercent / 100)
}

// Keep authored line breaks. Balance short headings without adding another line.
export function wrapChartTitle(value: string, size: number, width: number, family: string, weight: number) {
  const wrap = (text: string, limit: number) => wrapMeasuredText(text, size, limit, family, weight)
  const original = wrap(value, width)
  if (original.lines < 2 || original.lines > 4 || value.includes('\n')) return original
  const glued = value.replace(/(\d) (?=(?:раза?|раз|лет|год[ау]?|года|млн|млрд|тыс\.?|руб\.?|км|мин|%|₽)(?:$|[\s.,!?]))/giu, '$1\u00a0')
    .replace(/(^|\s)([вксуоаи]) (?=\S)/giu, '$1$2\u00a0')
  let result = wrap(glued, width)
  if (result.lines > original.lines) return original
  const longest = Math.max(...glued.split(/ +/).map(word => measureTextWidth(word, size, family, weight)))
  let low = Math.max(longest, width * .5), high = width
  for (let i = 0; i < 8 && high - low > 1; i++) {
    const mid = (low + high) / 2
    const candidate = wrap(glued, mid)
    if (candidate.lines > original.lines) low = mid
    else { result = candidate; high = mid }
  }
  return result
}
