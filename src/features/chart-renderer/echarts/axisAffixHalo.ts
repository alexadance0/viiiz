/** A glyph silhouette, never a rectangular background over the plot. */
export function axisAffixHalo(style: { fontSize: number; [key: string]: unknown }, background: string | undefined) {
  const color = background ?? '#ffffff'
  return { type: 'group', silent: false, children: [
    { type: 'text', silent: false, cursor: 'pointer', style: { ...style, fill: color, stroke: color, lineWidth: Math.max(3, style.fontSize * .35), lineJoin: 'round' } },
    { type: 'text', silent: false, cursor: 'pointer', style },
  ] }
}
