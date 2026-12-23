import { measureTextWidth, wrapMeasuredText } from '../core/textMetrics'
import { waitForChartFonts } from '../core/textFonts'
import { parseProject } from '../features/projects/project'

// Write ordinary line breaks once, before placing annotations. The draft keeps
// the author's input so a later MCP resize can reflow an automatic break.
export async function balanceTitle(file: string) {
  const { config } = parseProject(file)
  const { title, titleText: { size, weight, fontFamily } } = config
  if (!title || config.titleHtml || /[\r\n]/.test(title)) return file
  const width = (config.canvasWidth ?? 1000) - (config.canvasMarginLeft ?? (config.multiples ? 40 : 32))
    - (config.canvasMarginRight ?? (config.multiples ? 40 : 24))
  await waitForChartFonts([fontFamily], config.customFonts)
  const wrap = (text: string) => wrapMeasuredText(text, size, width, fontFamily, weight)
  const count = wrap(title).lines
  if (count < 2 || count > 4) return file
  const words = title.split(' ')
  const measure = (s: string) => measureTextWidth(s, size, fontFamily, weight)
  const target = measure(title) / count
  // Minimize squared deviations from equal widths with a penalty for dangling prepositions.
  let previous = new Map([[0, { cost: 0, text: '' }]])
  for (let line = 1; line <= count; line++) {
    const next = new Map<number, { cost: number; text: string }>()
    for (const [start, prefix] of previous) {
      for (let end = start + 1; end <= words.length; end++) {
        const part = words.slice(start, end).join(' ')
        const length = measure(part)
        if (length > width) break
        const dangling = end < words.length && (/^(в|к|с|у|о|и|а|на|по|из|от|за|до)$/iu.test(words[end-1])
          || (/\d$/.test(part) && /^(год[ау]?|раза?|млн|млрд|лет|%)$/iu.test(words[end])))
        const cost = prefix.cost + (length - target) ** 2 + (dangling ? target ** 2 / 4 : 0)
        if (cost < (next.get(end)?.cost ?? Infinity)) next.set(end, { cost, text: prefix.text ? prefix.text + '\n' + part : part })
      }
    }
    previous = next
  }
  const balanced = previous.get(words.length)?.text
  if (!balanced || wrap(balanced).lines !== count) return file
  const raw = JSON.parse(file)
  raw.config.title = balanced
  return JSON.stringify(raw)
}
