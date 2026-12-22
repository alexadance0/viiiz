import type { ChartCanvasHandle } from '../components/ChartCanvas'
import type { ChartInput } from './chart'
import { parseProject, serializeProject } from '../features/projects/project'
import { legacyPointElementKey } from '../features/chart-types/line/compiler'

export function placeNotes(file:string, period: ChartInput['period'], chart: ChartCanvasHandle) {
  const project=parseProject(file)
  const {config,table}=project
  const plot=chart.getPlotBounds?.()
  const marks=chart.getMarkPositions?.()
  if (!plot || !marks?.size) throw Error('Cannot place notes on this chart. Use explicit coordinates.')
  const {left,right,top,bottom}=plot
  const occupied = [...document.querySelectorAll('.chart-canvas svg text')].map(el=>el.getBoundingClientRect())
  const points=[...marks.values()]
  if (period) {
    if (!['line','step-line','spline','bar'].includes(config.kind) || config.seriesField) throw Error('Period requires a wide line or vertical bar chart')
    const dates=table.rows.flatMap(row=>{
      const date=row[config.xField]
      if (!(date instanceof Date)) return []
      const point=config.yFields.map(name=>marks.get(legacyPointElementKey(name,date))).find(Boolean)
      return point ? [{day:date.toISOString().slice(0,10),x:point.x}] : []
    }).sort((a,b)=>a.x-b.x)
    const start=dates.findIndex(d=>d.day.startsWith(period.from))
    const end=dates.findLastIndex(d=>d.day.startsWith(period.to))
    if (start<0 || end<start) throw Error('Use observed date bounds in chronological order')
    const x=start ? (dates[start-1].x+dates[start].x)/2 : left
    const limit=end+1<dates.length ? (dates[end].x+dates[end+1].x)/2 : right
    config.decorations ??= []
    config.decorations.unshift({id:'mcp-period',type:'area',x,y:top,width:limit-x,height:bottom-top,
      color:period.color ?? '#657C94',opacity:.14,lineWidth:0,lineType:'solid',fitToPlot:true})
    if (period.label) {
      const width=Math.min(right-left, Math.max(100, period.label.length*9+24))
      config.annotations.push({id:'mcp-period-label',x:Math.min(right-width,Math.max(left,(x+limit-width)/2)),y:top+4,width,
        fontFamily:config.valueText.fontFamily,fontSize:15,backgroundColor:'transparent',borderColor:'transparent',textAlign:'center',
        fragments:[{id:'period',text:period.label,color:'#394359',bold:true,italic:false}]})
    }
  }
  for(const a of config.annotations) {
    const node=document.querySelector<HTMLElement>('[data-annotation-id="'+CSS.escape(a.id)+'"]')
    const height=node?.offsetHeight || 42
    const anchor=config.decorations?.find(d=>d.startAnchor?.annotationId===a.id)?.endAnchor?.elementKey
    const target=anchor && marks.get(anchor)
    if (anchor && !target) throw Error('Annotation target is not visible')
    const automatic=a.name==='__auto__' || a.id==='mcp-period-label'
    if (automatic) {
      delete a.name
      let best=Infinity
      const preferX=target ? target.x-a.width/2 : a.x
      const preferY=target ? target.y-height-40 : a.y
      for(let y=top+4;y+height<=bottom;y+=10) for(let x=left+2;x+a.width<=right;x+=12){
        if(a.id==='mcp-period-label' && Math.abs(x-preferX)>14) continue
        if(occupied.some(b=>x<b.right+5 && x+a.width>b.left-5 && y<b.bottom+4 && y+height>b.top-4)) continue
        if(points.some(p=>p.x>x-14 && p.x<x+a.width+14 && p.y>y-20 && p.y<y+height+20)) continue
        // Keep the leader clear of value labels and neighboring marks.
        const cx=x+a.width/2, cy=y+height/2
        if(target && occupied.some(b=>{
          for(let t=.06;t<1;t+=.04){
            const px=target.x+(cx-target.x)*t, py=target.y+(cy-target.y)*t
            if(px>b.left-3 && px<b.right+3 && py>b.top-3 && py<b.bottom+3) return true
          }
          return false
        })) continue
        const score=Math.hypot(x-preferX,y-preferY)
        if(score<best){best=score;a.x=x;a.y=y}
      }
      if(!Number.isFinite(best)) throw Error('No space for annotation. Shorten text or enlarge the canvas.')
    }
    occupied.push(new DOMRect(a.x,a.y,a.width,height))
  }
  return serializeProject(project,true)
}
