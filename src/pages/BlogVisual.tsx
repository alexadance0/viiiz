export type VisualKind = 'wave' | 'rings' | 'blocks' | 'bars' | 'dots' | 'stacked' | 'line' | 'columns'

export function BlogVisual({ kind }: { kind: VisualKind }) {
  if (kind === 'wave') return <svg viewBox="0 0 320 170" aria-hidden="true"><path className="blog-fill-a" d="M0 153C52 151 91 164 120 167C127 116 139 43 174 43C218 43 220 141 272 141C290 141 307 134 320 125V170H0Z"/><path className="blog-fill-b" d="M0 154C55 148 92 154 126 169C151 130 183 106 221 106C260 106 288 128 320 130V170H0Z"/></svg>
  if (kind === 'rings') return <svg viewBox="0 0 320 170" aria-hidden="true"><g className="blog-stroke" fill="none"><circle cx="160" cy="92" r="69"/><circle cx="160" cy="92" r="49"/><circle cx="160" cy="92" r="30"/><circle cx="160" cy="92" r="12"/></g></svg>
  if (kind === 'blocks') return <svg viewBox="0 0 320 170" aria-hidden="true"><path className="blog-fill-c" d="M0 68L68 18L139 54L115 118L190 170H0Z"/><path className="blog-fill-d" d="M45 93L111 53L234 102L198 170L92 130Z"/></svg>
  if (kind === 'bars') return <svg viewBox="0 0 320 170" aria-hidden="true"><path className="blog-fill-e" d="M0 15H231V41H0ZM0 55H278V81H0ZM0 95H126V121H0ZM0 135H302V161H0Z"/></svg>
  if (kind === 'dots') return <svg viewBox="0 0 320 170" aria-hidden="true"><g className="blog-fill-f"><circle cx="34" cy="125" r="10"/><circle cx="76" cy="105" r="15"/><circle cx="116" cy="119" r="8"/><circle cx="147" cy="71" r="12"/><circle cx="191" cy="82" r="18"/><circle cx="231" cy="44" r="9"/><circle cx="278" cy="30" r="14"/></g><path className="blog-stroke" d="M22 144L293 17"/></svg>
  if (kind === 'stacked') return <svg viewBox="0 0 320 170" aria-hidden="true"><path className="blog-fill-c" d="M0 91L67 35L132 67L109 119L180 170H0Z"/><path className="blog-fill-d" d="M43 112L104 68L230 117L201 170L96 145Z"/></svg>
  if (kind === 'line') return <svg viewBox="0 0 320 170" aria-hidden="true"><path className="blog-chart-grid" d="M0 34H320M0 68H320M0 102H320M0 136H320M64 0V170M128 0V170M192 0V170M256 0V170"/><path className="blog-line" fill="none" d="M0 137L48 116L91 124L139 72L182 87L229 38L271 59L320 17"/></svg>
  return <svg viewBox="0 0 320 170" aria-hidden="true"><path className="blog-fill-a" d="M24 121H61V170H24ZM82 81H119V170H82ZM140 102H177V170H140ZM198 42H235V170H198ZM256 66H293V170H256Z"/></svg>
}
