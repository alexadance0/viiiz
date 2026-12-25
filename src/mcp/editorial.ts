import type { ChartConfig, DataTable } from '../core/types'
import { slopePositionKey } from '../core/chartScale'
import { contrastRatio } from '../core/color'
import { highlight } from './guidance'
import { styledText } from './accents'
import type { ChartInput } from './chart'
import { addDetails } from './details'

export const calendarDay = (d:Date) =>
  [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')

export type DraftPeriod = (NonNullable<ChartInput['period']> & {gap?:boolean}) | null | undefined
type DraftLayout = { period?:DraftPeriod; callouts?:ChartInput['callouts']; rules:string[] }

// Work on the disposable project only. Recompute the evidence on every revision.
export function applyEditorial(input:ChartInput, c:ChartConfig, table:DataTable):DraftLayout {
  const rules:string[]=[]
  const layout:DraftLayout={period:input.period,callouts:input.callouts,rules}
  if (input.autoAccents===false || input.composition || input.exampleId || c.seriesField) return layout
  const s=input.settings ?? {}
  const fields=c.yFields
  const bar=c.kind==='bar'||c.kind==='horizontal-bar'
  const line=['line','step-line','spline'].includes(c.kind)
  const ru=/[а-яё]/i.test(c.title)
  const rows=table.rows.filter(r=>r[c.xField]!=null)
  const timed=rows.every(r=>r[c.xField] instanceof Date)
  const dateLabel=(v:unknown)=>v instanceof Date
    ? table.timeProfiles?.[c.xField]?.frequency==='annual' ? String(v.getFullYear()) : calendarDay(v)
    : String(v)
  const subtitle=(text:string)=>{
    if (s.subtitle!=null || s.showSubtitle===false || c.title.includes(text)) return
    c.subtitle=text
    c.showSubtitle=true
    rules.push('dw-text')
  }
  if (c.kind==='indexed-line') {
    const base=rows.find(r=>slopePositionKey(r[c.xField])===c.indexBaseXValue)
    if (base && !c.title.includes('100')) subtitle((ru?'Индекс, ':'Index, ')+dateLabel(base[c.xField])+' = 100')
    return layout
  }
  if ((!bar && !line) || !fields.length || !rows.length) return layout
  const single=fields.length===1
  const field=fields[0]
  const values=rows.flatMap(r=>fields.map(k=>r[k])).filter((v):v is number=>typeof v==='number')
  const mixed=values.some(v=>v<0) && values.some(v=>v>0) && c.yAxisScaleType!=='log'
    && (c.yAxisMin??-1)<0 && (c.yAxisMax??1)>0
  const freeColor=!input.colors && !s.palette && !s.paletteName && !s.color && !s.barFillColor &&
    !s.colorEncoding && !s.seriesStyles && !c.colorEncoding?.field && !input.elements && input.emphasis===undefined
  if (mixed) {
    if (s.showZeroLine==null) c.showZeroLine=true
    if (c.showZeroLine) {
      if (s.zeroLineWidth==null) c.zeroLineWidth=1.6
      if (s.zeroLineColor==null) c.zeroLineColor='#596271'
    }
    if (single && bar && freeColor && new Set(rows.map(r=>String(r[c.xField]))).size===rows.length) {
      c.colorEncoding={mode:'bins',field,thresholds:[0],binColors:['#C55324','#0072A8'],barTransition:'hard'}
      rules.push('dw-sign')
    }
  }
  const clean=!input.elements && !input.callouts && input.emphasis===undefined && input.period===undefined
  // Only match complete, unambiguous names. Never interpret a label as markup.
  const names=single && bar && !timed ? rows.map(r=>r[c.xField]) : !single && line ? fields : []
  function phrase(body:string,name:string,color:string) {
    if(name.length<3 || name.length>48 || !body.includes(name)) return
    const index=body.indexOf(name)
    if (/[\p{L}\p{N}]/u.test((body[index-1]??'')+(body[index+name.length]??''))) return
    const readable=(contrastRatio(color,c.canvasBackground || '#ffffff') ?? 0)>=4.5
    return styledText(body,[{text:name,bold:true,...(readable && {color})}])
  }
  const matches=names.filter((v):v is string=>typeof v==='string' && !!phrase(c.title,v,'#006B99'))
  const focus=input.emphasis?.mode==='focus' ? input.emphasis.series ?? field : undefined
  if (focus) {
    const color=c.seriesStyles[focus]?.color ?? '#0069A6'
    if (!input.titleHighlights && !s.titleText) c.titleHtml=phrase(c.title,focus,color)
    if (!input.subtitleHighlights && c.showSubtitle && !s.subtitleText) c.subtitleHtml=phrase(c.subtitle,focus,color)
    if (!input.noteHighlights && c.showNote && !s.noteText) c.noteHtml=phrase(c.note,focus,color)
    for (const [i,n] of (input.callouts??[]).entries()) {
      if(n.type!=='text' || !n.text || n.highlights || n.color) continue
      const annotation=c.annotations.find(a=>a.id==='mcp-note-'+i)
      if(annotation) annotation.html=phrase(n.text,focus,color)
    }
    if (c.titleHtml || c.subtitleHtml || c.noteHtml || c.annotations.some(a=>a.html)) rules.push('dw-repeat')
  } else if (matches.length===1 && !input.titleHighlights && !mixed && clean && freeColor && !s.titleText &&
      (!bar || rows[names.indexOf(matches[0])][field]!=null) && rows.length===table.rows.length) {
    const text=matches[0], color='#006B99'
    if (bar) {
      c.color='#B6C2CB'
      c.palette=[c.color]
      addDetails(c,table,[{row:names.indexOf(text)+1,color}],undefined)
    } else {
      highlight(c,table,{mode:'focus',series:text,accent:color})
    }
    c.titleHtml=phrase(c.title,text,color)
    rules.push(...(bar?['bogachev-title']:['dw-focus','dw-repeat']))
  }
  if (!line || !timed || rows.length!==table.rows.length || new Set(rows.map(r=>Number(r[c.xField]))).size!==rows.length) return layout
  const dates=rows.map((r,i)=>({date:r[c.xField] as Date,row:i+1,value:r[field],empty:fields.every(k=>r[k]==null)}))
    .sort((a,b)=>+a.date- +b.date)
  const first=dates[0],last=dates[dates.length-1]
  if (single && dates.length>=5 && !c.title.includes(String(first.date.getFullYear())) &&
      first.date.getFullYear()!==last.date.getFullYear() && !c.title.includes(String(last.date.getFullYear())) &&
      table.timeProfiles?.[c.xField]?.frequency==='annual' && !c.title.toLowerCase().includes(field.toLowerCase()) &&
      field.length>2 && field.length<=55 && !/^(value|значение|ряд \d+)$/i.test(field))
    subtitle(field+', '+dateLabel(first.date)+'–'+dateLabel(last.date))
  const gaps=dates.filter(d=>d.empty)
  if (gaps.length && c.missingMode==='gap') {
    const start=dates.indexOf(gaps[0]),end=dates.indexOf(gaps[gaps.length-1])
    const oneRun=end-start+1===gaps.length
    const annual=table.timeProfiles?.[c.xField]?.frequency==='annual'
    const interval=dateLabel(gaps[0].date)+(end>start?'–'+dateLabel(gaps[gaps.length-1].date):'')
    const label=ru
      ? annual ? 'Нет данных за '+interval+(end>start?' годы':' год') : 'Нет данных за '+interval
      : 'No data for '+interval
    if (clean && oneRun && start>0 && end<dates.length-1 && gaps.length/dates.length>=.09) {
      layout.period={gap:true,opacity:.16,from:calendarDay(dates[start-1].date),to:calendarDay(dates[end+1].date),label}
    } else if (s.note==null && s.showNote!==false && !input.period) {
      c.note=oneRun ? label
        : (ru?'Разрывы линии обозначают пропуски в данных.':'Breaks in the line indicate missing observations.')
      c.showNote=true
    }
    if (layout.period?.gap || (c.showNote && s.note==null)) rules.push('bogachev-gap')
    return layout
  }
  if (!single || !clean || c.kind!=='line' || dates.length<7 || values.length!==dates.length ||
      c.showValues || c.yAxisScaleType==='log' || c.numberOperation!=='none' || s.colorEncoding || s.seriesStyles) return layout
  // Conservative two-sided Tukey outer fence plus an isolation check on both neighbours.
  const sorted=values.slice().sort((a,b)=>a-b)
  const q1=sorted[Math.floor(sorted.length*.25)],q3=sorted[Math.floor(sorted.length*.75)]
  const fence=3*(q3-q1)
  const extremes=dates.filter(d=>Number(d.value)>q3+fence || Number(d.value)<q1-fence)
  if (extremes.length!==1) return layout
  const point=extremes[0],i=dates.indexOf(point),v=Number(point.value)
  if (!i || i===dates.length-1 || v<(c.yAxisMin??-Infinity) || v>(c.yAxisMax??Infinity)) return layout
  const range=sorted[sorted.length-1]-sorted[0]
  if ([i-1,i+1].some(j=>Math.abs(v-Number(dates[j].value))<range*.45)) return layout
  const format=(n:number)=>(c.numberPrefix??'')+n.toLocaleString(ru?'ru-RU':'en-US',{maximumSignificantDigits:12})+(c.numberSuffix??'')
  const value=format(v)
  const color=input.colors || s.color || s.palette || s.paletteName ? c.color : '#AC4219'
  if (value.length>30 || c.title.includes(value) && value.length>=3) return layout
  const previous=dates[i-1]
  const annual=table.timeProfiles?.[c.xField]?.frequency==='annual'
  const year=dateLabel(point.date)
  const before=format(Number(previous.value))
  const peak=v>q3
  const compare=annual && before.length+value.length<=13 && (c.canvasWidth??1000)>=850
  const period=annual ? (ru?'В '+year+' году':'In '+year) :
    point.date.toLocaleDateString(ru?'ru-RU':'en-GB',{day:'numeric',month:'long',year:'numeric'})
  let heading=ru ? period+' '+(peak?'максимум':'минимум')+' составил' : period+(peak?' the peak was':' the low was')
  if (compare) {
    const when=point.date.getFullYear()-previous.date.getFullYear()===1 ? period :
      (ru?'С '+dateLabel(previous.date)+' по '+year+' год':'From '+dateLabel(previous.date)+' to '+year)
    heading=ru ? when+' значение '+(peak?'выросло':'снизилось')+'\nс '+before+' до' :
      when+' the value '+(peak?'rose':'fell')+' from '+before+' to'
  }
  const text=heading+' '+value
  const readable=(contrastRatio(color,c.canvasBackground || '#ffffff') ?? 0)>=4.5
  layout.callouts=[{type:'text',text,to:{row:point.row},widthPercent:29,endGap:10,
    highlights:[{text:value,...(readable && {color}),bold:true,occurrence:heading.split(value).length}]}]
  addDetails(c,table,[{row:point.row,markerSize:10,showMarker:true,color}],layout.callouts)
  rules.push('bogachev-note')
  return layout
}
