export interface TextBounds { x: number; y: number; width: number; height: number }

export function textInspectorPosition(anchor: TextBounds, panel: { width: number; height: number }, viewport: { width: number; height: number }) {
  const margin = 12, gap = 12, width = Math.min(panel.width, viewport.width - margin * 2)
  const left = Math.max(margin, Math.min(anchor.x, viewport.width - width - margin))
  const top = Math.max(margin, Math.min(anchor.y, viewport.height - panel.height - margin))
  const candidates = [
    { left: anchor.x + anchor.width + gap, top, maxHeight: viewport.height - margin * 2, fits: anchor.x + anchor.width + gap + width <= viewport.width - margin },
    { left: anchor.x - width - gap, top, maxHeight: viewport.height - margin * 2, fits: anchor.x - width - gap >= margin },
    { left, top: anchor.y + anchor.height + gap, maxHeight: viewport.height - margin - anchor.y - anchor.height - gap, fits: true },
    { left, top: Math.max(margin, anchor.y - gap - panel.height), maxHeight: anchor.y - gap - margin, fits: true },
  ].filter((candidate) => candidate.fits && candidate.maxHeight > 40)
  const chosen = candidates.find((candidate) => candidate.maxHeight >= panel.height) ?? candidates.sort((a, b) => b.maxHeight - a.maxHeight)[0]
  return chosen ? { left: chosen.left, top: chosen.top, maxHeight: chosen.maxHeight } : { left: margin, top: margin, maxHeight: Math.max(40, viewport.height - margin * 2) }
}
