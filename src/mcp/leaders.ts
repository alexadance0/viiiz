import type { ChartAnnotation, ChartDecoration } from '../core/types'
import { decorationControls, textAnchorPoint, type DecorationPoint } from '../components/decorationGeometry'

export type TextLine = { left:number; right:number; top:number; bottom:number }

// A rich-text line can consist of several runs of different sizes.
function measureLines(node: HTMLElement, content: HTMLElement) {
  const box = node.getBoundingClientRect()
  const range = document.createRange()
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT)
  const lines: TextLine[] = []
  while (walker.nextNode()) {
    range.selectNodeContents(walker.currentNode)
    for (const rect of range.getClientRects()) {
      if (!rect.width || !rect.height) continue
      const next = { left:rect.left-box.left, right:rect.right-box.left, top:rect.top-box.top, bottom:rect.bottom-box.top }
      const last = lines.at(-1)
      if (!last || next.top >= last.bottom || next.bottom <= last.top) lines.push(next)
      else {
        last.left = Math.min(last.left,next.left)
        last.right = Math.max(last.right,next.right)
        last.top = Math.min(last.top,next.top)
        last.bottom = Math.max(last.bottom,next.bottom)
      }
    }
  }
  return lines
}

export function fitNote(a:ChartAnnotation, node:HTMLElement) {
  const content=node.querySelector<HTMLElement>('.annotation-foreground')
  if (!content) return []
  const lines=measureLines(node,content)
  if (!lines.length) return lines
  const css=getComputedStyle(content)
  const padding=parseFloat(css.paddingLeft)+parseFloat(css.paddingRight)+node.offsetWidth-node.clientWidth
  const width=Math.ceil(Math.max(...lines.map(l=>l.right-l.left))+padding+1)
  if (width>=a.width) return lines
  const original=node.style.width
  node.style.width=width+'px'
  const fitted=measureLines(node,content)
  if (fitted.length!==lines.length || fitted.some((l,i)=>Math.abs(l.right-l.left-lines[i].right+lines[i].left)>1)) {
    node.style.width=original
    return lines
  }
  // Preserve the text's visible alignment when removing unused width.
  a.x+=(a.width-width)*(a.textAlign==='right'?1:a.textAlign==='center' ? .5 : 0)
  a.width=width
  return fitted
}

// Radius at t=1 of a cubic Bézier. Small values mean the path turns
// almost entirely under the arrowhead, even when both tangents look right.
export function tipRadius(shape:ChartDecoration) {
  if (shape.type!=='curved-line') return Infinity
  const {first,second}=decorationControls(shape)
  const dx=shape.x+shape.width-second.x, dy=shape.y+shape.height-second.y
  const cross=Math.abs(dx*(first.y-second.y)-dy*(first.x-second.x))
  return cross<1e-6 ? Infinity : 1.5*Math.hypot(dx,dy)**3/cross
}

export function smoothLeader(d:ChartDecoration, a:ChartAnnotation, height:number, lines:TextLine[], target:DecorationPoint, fromLine?:number) {
  const anchor=d.startAnchor
  if (!anchor?.annotationId || d.type!=='curved-line' || d.controlPoints || d.curvature!=null) return d
  const dx=target.x-a.x
  const dy=target.y-a.y
  // Project the target onto the middle of the facing edge. Save a relative
  // anchor so editing the annotation still moves the tail with the text.
  if (!anchor.position && !fromLine) {
    const vertical=dy<0 ? 'top' : 'bottom'
    const horizontal=dx<0 ? 'left' : 'right'
    const aligned=(v:number,size:number)=>Math.abs(v-size/2)<=Math.min(size*.3,24)
    const facing=dy<0 ? lines[0] : lines.at(-1)
    const nearText=!facing || (dx>=facing.left-4 && dx<=facing.right+4)
    if (nearText && (anchor.side==='auto'||anchor.side===vertical) && aligned(dx,a.width) && (dy<0 || dy>height)){
      return {...d,type:'arrow' as const,startAnchor:{...anchor,side:vertical as 'top'|'bottom',
        position:{x:(dx+1)/(a.width+2),y:Number(dy>height)}}}
    }
    const adjacent=lines.find(l=>dy>=l.top && dy<=l.bottom)
    const flush=!lines.length || (adjacent && (dx<0 ? adjacent.left : a.width-adjacent.right)<14)
    if (flush && (anchor.side==='auto'||anchor.side===horizontal) && aligned(dy,height) && (dx<0 || dx>a.width)){
      return {...d,type:'arrow' as const,startAnchor:{...anchor,side:horizontal as 'left'|'right',
        position:{x:Number(dx>a.width),y:(dy+1)/(height+2)}}}
    }
  }
  const side=anchor.side!=='auto' ? anchor.side
    : fromLine ? (dx<a.width/2 ? 'left' : 'right')
    : dx<0 ? 'left' : dx>a.width ? 'right' : target.y<a.y ? 'top' : 'bottom'
  const lateral=side==='left'||side==='right'
  const requested=fromLine ? lines[fromLine-1] : undefined
  const line=requested ?? lines.reduce<TextLine|undefined>((best,l)=>!best || l.right-l.left>best.right-best.left ? l : best,undefined)
  const edge=side==='left' ? (line?.left ?? 0)-6 : (line?.right ?? a.width)+6
  // Invert textAnchorPoint's 1px outset to anchor to the actual ink of a short line.
  const position=anchor.position ?? (lateral && line
    ? { x:Math.max(0,Math.min(1,(edge+1)/(a.width+2))), y:((line.top+line.bottom)/2+1)/(height+2) }
    : { x:lateral ? Number(side==='right') : .5, y:lateral ? .5 : Number(side==='bottom') })
  const start=textAnchorPoint(a,position,height)
  const x=target.x-start.x, y=target.y-start.y
  const gap=Math.min(d.endGap ?? 0, Math.hypot(x,y)/3)
  // Start with a quarter circle. On elongated arcs extend the handle
  // on the shorter axis to distribute the bend across more of the path.
  const along=Math.max(1,Math.abs(lateral ? x : y))
  const across=Math.max(1,Math.abs(lateral ? y : x)-gap)
  const reach=(axis:number,other:number)=>axis*Math.min(.85,.552*Math.sqrt(Math.max(1,other/axis)))
  const sign=side==='left'||side==='top' ? -1 : 1
  const turn=across>5
  const departure=sign*(turn ? reach(along,across) : along*.4)
  const arrival=-Math.sign(lateral ? y : x)*reach(across,along)
  const first=lateral ? {x:departure,y:0} : {x:0,y:departure}
  const second=turn
    ? (lateral ? {x:0,y:arrival} : {x:arrival,y:0})
    : {x:lateral ? -departure:0,y:lateral ? 0:-departure}
  return {...d,startAnchor:{annotationId:anchor.annotationId,side,position},controlPoints:{first,second}}
}
