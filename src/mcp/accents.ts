import { z } from 'zod'
import { annotationTextHtml } from '../core/annotationHtml'

export const color = z.string().regex(/^#[0-9a-f]{6}$/i)
export const palette = z.array(color).min(1).max(20).optional().describe('Ordered hex colors. Use paletteIndex in text highlights to reuse a color.')
export const highlights = z.array(z.strictObject({
  text: z.string().min(1).max(600),
  occurrence: z.number().int().min(1).max(600).optional(),
  paletteIndex: z.number().int().min(1).max(20).optional().describe('1-based foreground from colors, exclusive with color. Updates on MCP palette changes.'),
  color: color.optional(), backgroundColor: color.optional(),
  bold: z.boolean().optional(), italic: z.boolean().optional(), underline: z.boolean().optional(),
  fontSize: z.number().min(8).max(100).optional(),
})).max(32).optional().describe('Style exact non-overlapping phrases in plain text. occurrence is 1-based, default first. Use series colors for names. No HTML.')

// Only generate markup from validated styles. Never accept HTML from a tool caller.
export function styledText(text: string, styles: z.infer<typeof highlights>, colors?: string[]) {
  if (!styles?.length) return undefined
  const ranges = highlights.parse(styles)!.map(style => {
    let start = 0
    for (let n = 0; n < (style.occurrence ?? 1); n++) {
      start = text.indexOf(style.text, n ? start + style.text.length : 0)
      if (start < 0) throw Error('Highlight not found: ' + style.text)
    }
    if (style.paletteIndex && style.color) throw Error('Choose either color or paletteIndex for ' + style.text)
    const ink = style.paletteIndex ? colors?.[style.paletteIndex - 1] : style.color
    if (style.paletteIndex && !ink) throw Error('Missing colors entry for paletteIndex ' + style.paletteIndex)
    const css = [
      ink && 'color:' + color.parse(ink),
      style.backgroundColor && 'background-color:' + style.backgroundColor,
      style.bold != null && 'font-weight:' + (style.bold ? 700 : 400),
      style.italic != null && 'font-style:' + (style.italic ? 'italic' : 'normal'),
      style.underline && 'text-decoration:underline',
      style.fontSize && 'font-size:' + style.fontSize + 'px',
    ].filter(Boolean).join(';')
    return { start, end: start + style.text.length, css: css || 'font-weight:700' }
  }).sort((a,b) => a.start - b.start)
  let cursor = 0, html = ''
  for (const { start, end, css } of ranges) {
    if (start < cursor) throw Error('Overlapping highlights. Combine styles on the same phrase.')
    html += annotationTextHtml(text.slice(cursor, start)) + '<span style="' + css + '">' + annotationTextHtml(text.slice(start, end)) + '</span>'
    cursor = end
  }
  return (html + annotationTextHtml(text.slice(cursor))).replace(/\r?\n/g, '<br>')
}
