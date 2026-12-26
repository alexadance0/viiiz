import { fitNote, smoothLeader, tipRadius } from './leaders'
import { decorationControls, resolveDecoration, type DecorationPoint } from '../components/decorationGeometry'
import type { PlotBounds } from '../components/chartDecorations'
import type { ChartDecoration, ChartConfig, DataTable } from '../core/types'
import type { ChartCanvasHandle } from '../components/ChartCanvas'
import { calendarDay, type DraftPeriod } from './editorial'
import type { ChartInput } from './chart'
import type { Space } from './space'
import { legacyPointElementKey } from '../features/chart-types/line/compiler'

// Sample the same cubic used by the editor, including user-specified handles.
export function trace(shape: ChartDecoration, steps=20) {
  const { x, y, width, height } = shape
  const { first, second } = decorationControls(shape)
  const path: DecorationPoint[] = []
  for (let i=1; i<steps; i++) {
    const t=i/steps, u=1-t
    if (shape.type !== 'curved-line') path.push({ x:x+width*t, y:y+height*t })
    else path.push({
      x:u**3*x+3*u*u*t*first.x+3*u*t*t*second.x+t**3*(x+width),
      y:u**3*y+3*u*u*t*first.y+3*u*t*t*second.y+t**3*(y+height),
    })
  }
  return path
}

// Both the miniature and final chart use observed mark positions on their own scales.
export function periodDecoration(config:ChartConfig,table:DataTable,period:NonNullable<DraftPeriod>,
  plot:PlotBounds,marks:ReadonlyMap<string,DecorationPoint>):ChartDecoration {
  const {left,right,top,bottom}=plot
  if (!['line','step-line','spline','bar','dual-axis'].includes(config.kind) || config.seriesField) throw Error('Period requires a wide line or vertical bar or dual-axis chart')
  const dates=table.rows.flatMap(row=>{
    const date=row[config.xField]
    if (!(date instanceof Date)) return []
    const point=config.yFields.map(name=>marks.get(legacyPointElementKey(name,date))).find(Boolean)
    return point ? [{day:calendarDay(date),x:point.x}] : []
  }).sort((a,b)=>a.x-b.x)
  const start=dates.findIndex(d=>d.day.startsWith(period.from))
  const end=dates.findLastIndex(d=>d.day.startsWith(period.to))
  if (start<0 || end<start) throw Error('Use observed date bounds in chronological order')
  const line=period.mode==='line'
  if (line && (start!==end || period.from!==period.to)) throw Error('Use a single unambiguous date for an event line.')
  const x=line || period.mode==='gap' ? dates[start].x : start ? (dates[start-1].x+dates[start].x)/2 : left
  const limit=line || period.mode==='gap' ? dates[end].x : end+1<dates.length ? (dates[end].x+dates[end+1].x)/2 : right
  if (line) return {id:'mcp-period',type:'vertical-line',x,y:top,width:0,height:bottom-top,
      color:period.color ?? '#657C94',opacity:period.opacity ?? .9,lineWidth:1.5,lineType:'dashed'}
  return {id:'mcp-period',type:'area',x,y:top,width:limit-x,height:bottom-top,
      color:period.color ?? '#657C94',opacity:period.opacity ?? .22,lineWidth:0,lineType:'solid',fitToPlot:true}
}

export function placeNotes(config:ChartConfig,table:DataTable,period:DraftPeriod,chart:ChartCanvasHandle,
  canvas:HTMLElement,space:Space|undefined,inputs:ChartInput['callouts']|null) {
  const frame=canvas.getBoundingClientRect()
  const plot=chart.getPlotBounds?.()
  const marks=chart.getMarkPositions?.()
  if (!plot || !marks?.size) throw Error('Cannot place notes on this chart. Use explicit coordinates.')
  const {left,right,top,bottom}=plot
  const occupied = [...canvas.querySelectorAll('.chart-canvas svg text')].filter(el=>!el.closest('[data-annotation-id]') && el.getAttribute('fill-opacity')!=='0').map(el=>{
    const r=el.getBoundingClientRect()
    return new DOMRect(r.left-frame.left,r.top-frame.top,r.width,r.height)
  })
  const points=[...marks.values()]
  // Mark the space between observations too. A short series can have long
  // diagonals with no markers anywhere near the middle of the segment.
  // Summed-area table on a 4px grid keeps collision queries constant-time
  // even when a dense series crosses the plot thousands of times.
  const cols=Math.ceil((right-left)/4)+2, rows=Math.ceil((bottom-top)/4)+2
  const grid=new Uint32Array(cols*rows)
  const col=(x:number)=>Math.max(0,Math.min(cols-1,Math.floor((x-left)/4)+1))
  const rowAt=(y:number)=>Math.max(0,Math.min(rows-1,Math.floor((y-top)/4)+1))
  const hitsLine=(x:number,y:number,w:number,h:number)=>{
    const l=Math.max(0,col(x)-1), r=col(x+w), t=Math.max(0,rowAt(y)-1)*cols, b=rowAt(y+h)*cols
    return grid[b+r]-grid[b+l]-grid[t+r]+grid[t+l]>0
  }
  const troughs=new Set<string>()
  if (config.kind === 'line' && !config.seriesField && config.annotations.length) {
    for (const name of config.yFields) {
      let previous: DecorationPoint | undefined
      let lastKey = ''
      let last: DecorationPoint | undefined
      for (const row of table.rows) {
        const key=legacyPointElementKey(name,row[config.xField])
        const point = marks.get(key)
        if (previous && last && point && last.y>previous.y && last.y>point.y) troughs.add(lastKey)
        if (last && point) {
          const dx=point.x-last.x, dy=point.y-last.y
          const count=Math.min(cols+rows, Math.ceil(Math.hypot(dx,dy)/4))
          for(let i=1;i<count;i++) grid[rowAt(last.y+dy*i/count)*cols+col(last.x+dx*i/count)]=1
        }
        previous=last
        lastKey=key
        last=point
      }
    }
    for(let y=1;y<rows;y++) for(let x=1;x<cols;x++){
      const i=y*cols+x
      grid[i]+=grid[i-1]+grid[i-cols]-grid[i-cols-1]
    }
  }
  if (period) {
    const shape=periodDecoration(config,table,period,plot,marks)
    const {x}=shape, limit=x+shape.width, line=period.mode==='line'
    config.decorations ??= []
    config.decorations.unshift(shape)
    if (period.label) {
      const width=Math.min(right-left, Math.max(100, period.label.length*9+24))
      const labelX=line ? (right-x>width+12 ? x+10 : x-width-10) : (x+limit-width)/2
      config.annotations.push({id:'mcp-period-label',x:Math.min(right-width,Math.max(left,labelX)),y:top+4,width,
        fontFamily:config.valueText.fontFamily,fontSize:15,backgroundColor:'transparent',borderColor:'transparent',textAlign:'center',
        fragments:[{id:'period',text:period.label,color:'#394359',bold:true,italic:false}]})
    }
  }
  const automatic = (a: typeof config.annotations[number]) => a.name === '__auto__' || a.id === 'mcp-period-label'
  const routes: DecorationPoint[] = []
  // Independent arrows and guides already occupy space before notes are placed.
  const independent=(config.decorations??[]).filter(d=>!d.hidden && d.type!=='area' && !d.startAnchor)
  if (independent.length) {
    const targets=Array.from(marks,([key,p])=>({...p,key,label:''}))
    for(const d of independent) routes.push(...trace(resolveDecoration(d,[],targets,{}),64))
  }
  const notes: DOMRect[] = []
  // Reserve fixed text first regardless of the order supplied by the caller.
  for (const a of [...config.annotations].sort((a,b) => Number(automatic(a))-Number(automatic(b)))) {
    const node=canvas.querySelector<HTMLElement>('[data-annotation-id="'+CSS.escape(a.id)+'"]')
    const links=(config.decorations ?? []).filter(d=>d.startAnchor?.annotationId===a.id).map(d=>{
      const key=d.endAnchor?.elementKey
      const point=key && marks.get(key)
      if (!point) throw Error('Annotation target is not visible. Check row and series.')
      return { d, point: { ...point, key, label:'' } }
    })
    const smooth = links.some(({d})=>d.type==='curved-line' && !d.controlPoints && d.curvature==null)
    const lines=(smooth || automatic(a)) && node ? fitNote(a,node) : []
    const height=node?.offsetHeight || 42
    const input=inputs?.[Number(a.id.replace('mcp-note-',''))]
    const requested=input?.arrows?.map(l=>l.fromLine??input.fromLine)??[input?.fromLine]
    if (requested?.some(n=>n && n>lines.length)) throw Error('fromLine exceeds rendered line count. Check line breaks or omit fromLine.')
    const resolve = (x:number,y:number,commit=false) => links.map(({d,point},i) => {
      const note={...a,x,y}
      const shape=smoothLeader(d,note,height,lines,point,requested?.[i])
      if (commit && shape!==d) Object.assign(d,shape)
      return resolveDecoration(shape,[note],[point],{[a.id]:height})
    })
    if (automatic(a)) {
      delete a.name
      let best=Infinity
      const zone=input?.zone
      const preferX=zone ? zone.includes('left') ? left+12 : zone.includes('right') ? right-a.width-12 : (left+right-a.width)/2 : links.length ? links.reduce((sum,l)=>sum+l.point.x,0)/links.length-a.width/2 : a.x
      const clearance=smooth ? Math.max(40,Math.min(110,height*.95)) : 40
      const below=links.length>0 && links.every(({point})=>troughs.has(point.key))
      const preferY=zone ? zone.includes('top') ? top+12 : zone.includes('bottom') ? bottom-height-12 : (top+bottom-height)/2 : below ? Math.max(...links.map(l=>l.point.y))+clearance : links.length ? Math.min(...links.map(l=>l.point.y))-height-clearance : a.y
      const minX=Math.max(left+2,config.annotationLayout ? 28 : 0)
      const maxX=Math.min(right,(config.canvasWidth??1000)-(config.annotationLayout ? 28 : 0))-a.width
      const step=right-left<500?6:10
      for(let y=top+4;y+height<=bottom;y+=step) for(let x=minX;x<=maxX;x+=step){
        if(a.id==='mcp-period-label' && Math.abs(x-preferX)>14) continue
        const score=Math.hypot(x-preferX,y-preferY)
        if(score>=best) continue
        if(occupied.some(b=>x<b.right+5 && x+a.width>b.left-5 && y<b.bottom+4 && y+height>b.top-4)) continue
        if(points.some(p=>p.x>x-14 && p.x<x+a.width+14 && p.y>y-20 && p.y<y+height+20)) continue
        const inside = (p:DecorationPoint)=>p.x>x && p.x<x+a.width && p.y>y && p.y<y+height
        if(routes.some(inside)) continue
        let penalty=hitsLine(x-3,y-3,a.width+6,height+6) ? 500 : 0
        if(space){
          const ink=space.inkAt(x,y,a.width,height)
          if(ink) penalty+=500+Math.min(500,ink*3)
          penalty+=Math.min(80,space.inkAt(x-10,y-8,a.width+20,height+16))
        }
        if(notes.some(b=>x<b.right+24 && x+a.width>b.left-24 && y<b.bottom+26 && y+height>b.top-26)) penalty+=48
        if (score+penalty>=best) continue
        const siblings:DecorationPoint[]=[]
        for (const [index,line] of resolve(x,y).entries()) {
          const path=trace(line,Math.max(20,Math.min(160,Math.ceil(Math.hypot(line.width,line.height)/4))))
          const distance=Math.hypot(line.width,line.height)
          // Discourage stubs, long detours and straight diagonals. A manually
          // supplied curve or side is never replaced during the search.
          penalty+=distance*.12 + Math.max(0,24-distance)*6
          if(line.type==='arrow') penalty+=Math.min(Math.abs(line.width),Math.abs(line.height))*3
          if(line.controlPoints && !links[index].d.controlPoints) {
            const {first,second}=line.controlPoints
            penalty+=Math.max(0,22-tipRadius(line))*8
            // Leave room for both legs before resorting to a flattened arc.
            const w=Math.abs(line.width), h=Math.abs(line.height)
            penalty+=Math.max(0,Math.max(w,h)-2.5*Math.min(w,h))*.7
            if (first.x && (first.x*line.width<=0 || Math.abs(line.width)<25)) penalty+=180
            if (first.y) penalty+=80
            if (troughs.has(links[index].point.key) ? second.y<=0 || line.height> -18 : second.y>=0 || line.height<18) penalty+=60
          }
          if(path.some(p=>(lines.length ? lines.some(l=>p.x>x+l.left-1 && p.x<x+l.right+1 && p.y>y+l.top && p.y<y+l.bottom) : inside(p)) || p.x<left || p.x>right || p.y<top || p.y>bottom ||
            occupied.some(b=>p.x>b.left-3 && p.x<b.right+3 && p.y>b.top-3 && p.y<b.bottom+3))) {
            penalty=Infinity
            break
          }
          if(path.some(p=>Math.hypot(p.x-links[index].point.x,p.y-links[index].point.y)>12 && (hitsLine(p.x-4,p.y-4,8,8) || space?.inkAt(p.x-2,p.y-2,4,4)))) penalty+=160
          const crossesRoute=(route:DecorationPoint[])=>path.some(p=>route.some(q=>Math.abs(p.x-q.x)<6 && Math.abs(p.y-q.y)<6))
          if(crossesRoute(routes) || crossesRoute(siblings)) penalty+=140
          if(links.length>1) siblings.push(...path)
        }
        if(score+penalty<best){best=score+penalty;a.x=x;a.y=y}
      }
      if(!Number.isFinite(best)) throw Error('No space for annotation. Shorten text or enlarge the canvas.')
    }
    for (const line of resolve(a.x,a.y,true)) routes.push(...trace(line,96))
    const box=new DOMRect(a.x,a.y,a.width,height)
    occupied.push(box)
    notes.push(box)
  }
}
