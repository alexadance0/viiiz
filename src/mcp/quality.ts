import type { ChartConfig, DataTable } from '../core/types'
import type { ChartCanvasHandle } from '../components/ChartCanvas'
import { resolveDecoration, type DecorationPoint as Point } from '../components/decorationGeometry'
import { legacyPointElementKey } from '../features/chart-types/line/compiler'
import { tipRadius } from './leaders'
import { trace } from './layout'

type Box = Pick<DOMRect,'left'|'right'|'top'|'bottom'> & { label:string }
const fixes = {
  clipped:'Move inward or increase canvas size',
  overlap:'Separate labels, shorten text or reduce label frequency',
  dense:'Increase spacing or show fewer tick labels, retaining endpoints',
  wording:'Rewrite dot-separated headings or annotations as natural phrases. Keep explicit user text, formulas and units unchanged.',
  orphan:'Rebalance the title with an explicit line break',
  contrast:'Darken light text or adjust the note background',
  faint:'Increase area opacity or darken its fill',
  arrowText:'Move the note or change the departure side and handles',
  arrows:'Separate arrow routes or use opposite sides of the note',
  arrowLine:'Route the arrow through empty space, keeping the data target',
  tightBend:'Move the note higher or closer horizontally. Leave room for a quarter turn, omit manual handles or lengthen the arrival handle.',
  gap:'Fit note width to text or change the attachment side',
}
type Code = keyof typeof fixes
const inside=(p:Point,b:Box)=>p.x>b.left && p.x<b.right && p.y>b.top && p.y<b.bottom
export function crosses(a:Point,b:Point,c:Point,d:Point) {
  const turn=(p:Point,q:Point,r:Point)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)
  return turn(a,b,c)*turn(a,b,d)<0 && turn(c,d,a)*turn(c,d,b)<0
}

// Coordinates are CSS pixels on the full-size, settled preview. Heuristics
// are review hints, never reasons to reject a user-selected design.
export function checkBoxes(boxes:Box[],w:number,h:number,report:(code:Code,...items:string[])=>void) {
  const sorted=[...boxes].sort((a,b)=>a.left-b.left)
  sorted.forEach((a,i)=>{
    if(a.left < -2 || a.top < -2 || a.right>w+2 || a.bottom>h+2) report('clipped',a.label)
    for(let j=i+1;j<sorted.length && sorted[j].left<a.right+3;j++){
      const b=sorted[j]
      const overlapY=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
      if(overlapY<3) continue
      if(a.right-b.left>3 && b.right-b.left>3) report('overlap',a.label,b.label)
      else if(Math.abs(a.top-b.top)<2 && b.left>=a.right) report('dense',a.label,b.label)
    }
  })
}

// Flag likely prose separators only. Keep numeric products and unit symbols intact.
export function hasProseSeparator(text:string) {
  return /(?:\p{L}{3,}\s+[·•∙]\s+[\p{L}\p{N}]{2,}|[\p{L}\p{N}]{2,}\s+[·•∙]\s+\p{L}{3,})/u.test(text)
}

export function audit(canvas:HTMLElement,config:ChartConfig,table:DataTable,chart:ChartCanvasHandle|null,offset=0) {
  const issues:{code:Code;items:string[];fix:string}[]=[]
  const counts=new Map<Code,number>()
  function report(code:Code,...items:string[]) {
    const n=(counts.get(code)??0)+1
    counts.set(code,n)
    if(n<=2) issues.push({code,items,fix:fixes[code]})
  }
  const boxes:Box[]=[]
  const heights:Record<string,number>={}
  const notes=new Map<string,Box[]>()
  function add(r:DOMRect,label:string) {
    const box={left:r.left,right:r.right,top:r.top,bottom:r.bottom,label:label.trim().slice(0,42)}
    if(r.width && r.height && box.label) boxes.push(box)
    return box
  }
  for(const el of canvas.querySelectorAll('svg text')){
    if(el.closest('[data-annotation-id]') || !el.checkVisibility({opacityProperty:true,visibilityProperty:true}) || Number(getComputedStyle(el).fillOpacity)===0) continue
    add(el.getBoundingClientRect(),el.textContent??'')
  }
  // Compare rendered text colors with the note and canvas fills. Check the
  // PNG separately where a note sits directly over a data mark.
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})!
  function colors(fg:string,alpha:number,bg='transparent') {
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,2,1)
    ctx.fillStyle=config.canvasBackground || '#fff'
    ctx.fillRect(0,0,2,1)
    ctx.fillStyle=bg
    ctx.fillRect(0,0,2,1)
    ctx.fillStyle=fg
    ctx.globalAlpha=alpha
    ctx.fillRect(1,0,1,1)
    ctx.globalAlpha=1
    return ctx.getImageData(0,0,2,1).data
  }
  function luminance(px:Uint8ClampedArray,offset:number){
    return [.2126,.7152,.0722].reduce((sum,weight,i)=>{
      const u=px[offset+i]/255
      return sum+weight*(u<=.04045?u/12.92:((u+.055)/1.055)**2.4)
    },0)
  }
  for(const el of canvas.querySelectorAll<HTMLElement>('[data-annotation-id]')){
    const id=el.dataset.annotationId!
    heights[id]=el.offsetHeight
    const foreground=el.querySelector<HTMLElement>('.annotation-foreground')??el
    if (hasProseSeparator(foreground.textContent??'')) report('wording',id)
    const walker=document.createTreeWalker(foreground,NodeFilter.SHOW_TEXT)
    const range=document.createRange()
    const fragments:DOMRect[]=[]
    while(walker.nextNode()){
      const node=walker.currentNode
      const value=node.textContent?.trim()
      if(!value || !node.parentElement) continue
      range.selectNodeContents(node)
      fragments.push(...range.getClientRects())
      const style=getComputedStyle(node.parentElement)
      const px=colors(style.color,1,getComputedStyle(el).backgroundColor)
      const ratio=(luminance(px,0)+.05)/(luminance(px,4)+.05)
      if(Math.max(ratio,1/ratio)<3) report('contrast',value.slice(0,42))
    }
    // Merge inline fragments into one box per visual line.
    const lines:DOMRect[]=[]
    for(const r of fragments){
      if(!r.width || !r.height) continue
      const line=lines.find(l=>Math.abs(l.top-r.top)<3)
      if(!line) lines.push(DOMRect.fromRect(r))
      else {
        const right=Math.max(line.right,r.right)
        line.x=Math.min(line.left,r.left)
        line.width=right-line.x
      }
    }
    notes.set(id,lines.map(r=>add(r,foreground.innerText)))
  }
  const limit=1500
  checkBoxes(boxes.slice(0,limit),canvas.clientWidth,canvas.clientHeight,report)
  for (const body of [config.title,config.showSubtitle && config.subtitle,config.showNote && config.note]) {
    if (body && hasProseSeparator(body)) report('wording',body.slice(0,42))
  }
  const title=config.title?.trim().split(/\r?\n/)
  if(title?.length>1 && title.at(-1)!.length<Math.min(12,title[0].length*.25) && !title.at(-1)!.includes(' ')) report('orphan',title.at(-1)!)
  const marks=chart?.getMarkPositions?.()
  const targets=Array.from(marks??[],([key,p])=>({...p,key,label:key}))
  let partial=boxes.length>limit || !!config.multiples
  const routes:{label:string;path:Point[]}[]=[]
  for(const [i,d] of (config.decorations??[]).entries()){
    if(d.hidden) continue
    const label=(d.type==='area'?'area ':'leader ')+(i+1)
    if(d.type==='area'){
      const px=colors(d.color,d.opacity)
      if(Math.max(...[0,1,2].map(k=>Math.abs(px[k]-px[k+4])))<13) report('faint',label)
      continue
    }
    if(routes.length>=24){partial=true;continue}
    const shape=resolveDecoration(d,config.annotations,targets,heights)
    if(shape.endArrow && tipRadius(shape)<14) report('tightBend',label)
    const path=[{x:shape.x,y:shape.y},...trace(shape,64),{x:shape.x+shape.width,y:shape.y+shape.height}]
    if(path.some(p=>p.x< -2 || p.y< -2 || p.x>canvas.clientWidth+2 || p.y>canvas.clientHeight+2)) report('clipped',label)
    const lines=notes.get(d.startAnchor?.annotationId??'')
    if(lines?.length && lines.every(b=>Math.hypot(Math.max(0,b.left-shape.x,shape.x-b.right),Math.max(0,b.top-shape.y,shape.y-b.bottom))>24)) report('gap',label)
    const hit=boxes.slice(0,limit).find(b=>path.some(p=>inside(p,b)))
    if(hit) report('arrowText',label,hit.label)
    const intersects=(a:Point,b:Point)=>path.some((p,k)=>k>0 && crosses(path[k-1],p,a,b))
    for(const other of routes) if(other.path.some((p,k)=>k>0 && intersects(other.path[k-1],p))) report('arrows',label,other.label)
    routes.push({label,path})
    if(marks && config.kind==='line' && !config.seriesField){
      for(const field of config.yFields){
        let prev:Point|undefined
        for(const row of table.rows){
          const p=marks.get(legacyPointElementKey(field,row[config.xField]))
          if(prev && p && intersects(prev,p)){report('arrowLine',label,field.slice(0,42));break}
          prev=p
        }
      }
    }
  }
  const bounds=chart?.getPlotBounds?.()
  const round=Math.round
  const size=20
  const end=offset+size
  const geometry={
    units:'CSS px from canvas top left. Text tuples: label,x,y,width,height. Marks: key,x,y. Ink grid covers plot, # = visible ink, spaces approximate only. Verify PNG.',
    width:canvas.clientWidth,height:canvas.clientHeight,
    plot:bounds && {left:round(bounds.left),right:round(bounds.right),top:round(bounds.top),bottom:round(bounds.bottom)},
    marks:targets.slice(offset,end).map(p=>[p.key.slice(0,100),round(p.x),round(p.y)]),
    text:boxes.slice(offset,end).map(b=>[b.label,round(b.left),round(b.top),round(b.right-b.left),round(b.bottom-b.top)]),
    offset,nextOffset:end<Math.max(targets.length,boxes.length)?end:undefined,ink:undefined as string[]|undefined,
  }
  return {geometry,issues,counts:Object.fromEntries(counts),labels:boxes.length,partial,leaders:routes.length}
}
export type Quality = ReturnType<typeof audit>
