import type { ChartCanvasHandle } from '../components/ChartCanvas'
import type { ChartConfig } from '../core/types'
import { parseProject, serializeProject } from '../features/projects/project'
import type { ChartInput } from './chart'
import { placeNotes } from './layout'
import { audit, type Quality } from './quality'
import { measureSpace, readRaster, type Raster } from './space'

type Notes=ChartInput['callouts']
export type PanelNotes=Array<Notes|null>
export type PanelView={config:ChartConfig; handle:ChartCanvasHandle}

// Panel dimensions depend on shared axes and headings. Resolve percentages
// against the actual panel, before measuring wrapped text in the DOM.
export function sizeNotes(panel:ChartConfig,source:ChartConfig,notes:Notes) {
  const width=panel.canvasWidth!,height=panel.canvasHeight!
  const sx=width/(source.canvasWidth??1000),sy=height/(source.canvasHeight??563)
  const annotations=source.annotations.map(a=>{
    const note=notes?.[Number(a.id.replace('mcp-note-',''))]
    const limit=note?.widthPercent==null && a.name==='__auto__' ? Math.min(230,width*.47) : a.width*sx
    return {...a,x:a.x*sx,y:a.y*sy,width:limit}
  })
  const decorations=source.decorations?.map(d=>({...d,x:d.x*sx,y:d.y*sy,width:d.width*sx,height:d.height*sy}))
  return {...panel,annotations,decorations}
}

function localView(canvas:HTMLElement,handle:ChartCanvasHandle,config:ChartConfig,raster?:Raster){
  const frame=canvas.getBoundingClientRect()
  const plot=handle.getPlotBounds?.()
  const marks=handle.getMarkPositions?.()
  // ChartCanvas returns viewport marks but its plot bounds are already local.
  for(const p of marks?.values()??[]){p.x-=frame.left;p.y-=frame.top}
  const chart={...handle,getMarkPositions:()=>marks}
  const space=raster && plot && plot.right>plot.left && plot.bottom>plot.top
    ? measureSpace(raster,frame,plot,config.canvasBackground) : undefined
  return {chart,space,frame}
}

export function previewAnalysis(canvas:HTMLElement,source:string,root:()=>ChartCanvasHandle|null,views:Map<number,PanelView>,panelNotes?:PanelNotes) {
  const panelCanvas=(i:number)=>{
    const node=canvas.querySelector<HTMLElement>('[data-panel-index="'+i+'"] .chart-canvas-shell')
    if(!node)throw Error('Missing canvas for panel '+(i+1))
    return node
  }
  return {
    async arrange(image:string,period:ChartInput['period'],notes:Notes) {
      const project=parseProject(source)
      const {config,table}=project
      const raster=await readRaster(image,canvas)
      if(!config.multiples){
        const {chart,space}=localView(canvas,root()!,config,raster)
        placeNotes(config,table,period,chart,canvas,space,notes)
      }else config.multiples.panels.forEach((panel,i)=>{
        if(!panel || !panelNotes?.[i]?.length)return
        const view=views.get(i)
        if(!view)throw Error('Missing panel '+(i+1))
        const node=panelCanvas(i)
        const rendered=structuredClone(view.config)
        const {chart,space}=localView(node,view.handle,rendered,raster)
        try {
          if(rendered.annotations.some(a=>a.name==='__auto__') || rendered.decorations?.some(d=>d.startAnchor))
            placeNotes(rendered,table,null,chart,node,space,panelNotes[i])
        } catch(error) {
          throw Error('Panel '+(i+1)+': '+(error instanceof Error?error.message:'Cannot arrange annotations'))
        }
        const {annotations,decorations,annotationLayout}=rendered
        Object.assign(panel.config,{annotations,decorations,annotationLayout})
      })
      return serializeProject(project,true)
    },
    async quality(offset:number,image:string):Promise<Quality>{
      const {config,table}=parseProject(source)
      const raster=await readRaster(image,canvas).catch(()=>undefined)
      const handle=root()
      const main=handle && localView(canvas,handle,config,raster)
      const result:Quality=audit(canvas,config,table,main?.chart??null,offset,main?.space)
      if(config.multiples)result.panels=config.multiples.panels.flatMap((panel,i)=>{
        const view=views.get(i)
        if(!panel || !view)return []
        const node=panelCanvas(i)
        const {chart,space,frame}=localView(node,view.handle,view.config,raster)
        const {geometry:{units,...geometry},...report}=audit(node,view.config,table,chart,offset,space)
        return [{index:i+1,title:view.config.title,origin:[Math.round(frame.left),Math.round(frame.top)],geometry,...report}]
      })
      return result
    },
  }
}
