import { previewOrigin } from './download'
import { baseStyles, brandMark, footerStyles } from './card'
import { miniatures } from './miniatures'

export const choiceUri = 'ui://viiiz/choices-v10.html'
export const choiceHtml = `<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
${baseStyles}
${footerStyles}
h2{font-size:18px;line-height:1.25;letter-spacing:-.025em;margin:18px 18px 10px}
#summary{margin:-4px 18px 14px}
#items{padding:0 10px}
#items label{cursor:pointer;display:flex;align-items:center;gap:15px;min-height:44px;padding:10px;border-radius:10px;overflow-wrap:anywhere}
#items label:hover{background:color-mix(in srgb,var(--ink) 4%,var(--paper))}
#items label:has(:checked){background:color-mix(in srgb,var(--accent) 8%,var(--paper))}
#items .recommend{font-size:12px;font-weight:650;color:var(--accent);margin-bottom:3px}
:root{--accent:var(--ink)}
#summary{overflow-wrap:anywhere}
#actions button:focus-visible,textarea:focus-visible{outline:2px solid var(--ink)}
input{margin:0;accent-color:var(--accent);width:17px;height:17px;flex:none}
.native{overflow:hidden;position:relative;pointer-events:none;background:white;aspect-ratio:480/228}
canvas,.native{width:clamp(62px,17vw,100px);height:auto;flex:none}
#items label span{flex:1;min-width:0}
strong{display:block;font-weight:600;letter-spacing:-.012em}
small{display:block;font-size:13px;color:var(--muted);margin-top:2px;font-variant-numeric:tabular-nums}
small:empty,#status:empty{display:none}
#note,#status{margin:6px 20px 12px;color:var(--muted);font-size:12px;overflow-wrap:anywhere}
textarea{font:inherit;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:10px}
textarea{margin:8px 18px;width:calc(100% - 36px);resize:vertical}
textarea::placeholder{color:var(--muted)}
footer{margin-top:6px;flex-wrap:wrap}
#actions{margin-left:auto}
@media(max-width:620px){
  footer{padding:12px;gap:10px}
  #brand svg{width:26px}
  #items label{gap:9px;padding:9px 7px}small{font-size:12px}
  #actions button{padding:10px 12px}
}
#actions #back[hidden]{display:none}
#actions #back{background:transparent;color:var(--ink);padding-inline:6px}
h2:focus{outline:none}
@media(max-width:360px){footer:has(#back:not([hidden])) #brand strong{display:none}}
</style>
<body><h2 tabindex="-1">Как визуализировать данные?</h2><small id="summary"></small>
<form hidden>
<div id="items"></div>
<textarea hidden maxlength="600" aria-label="Свой вариант" placeholder="Что хотите показать?"></textarea>
<p id="note" hidden></p>
<p id="status" role="status"></p>
<footer>${brandMark}<strong>Виииз</strong></div>
<div id="actions"><button type="button" id="back" hidden>Назад</button><button id="submit">Построить</button></div></footer></form>
<script>
${miniatures}
const el=s=>document.querySelector(s), form=el('form'), custom=el('textarea'), statusLine=el('#status')
const send=msg=>parent.postMessage({jsonrpc:'2.0',...msg},'*')
const submit=el('#submit'),back=el('#back'),heading=el('h2')
let choices, selected, active, accents=false, timer, pending, preview, sequence=2, summary, direct
const plots=[]
function refresh(){
  plots.forEach(plot=>{
    const {canvas,c}=plot
    const file=preview?.native?.[c.previewKey??c.kind]
    if(!file && c.previewKey!=null)return
    if(!file)return draw(canvas,c,c.kind,preview)
    if(!canvas.isConnected)return
    if(!document.getElementById('preview-css')){
      const css=document.createElement('link')
      css.id='preview-css';css.rel='stylesheet';css.href='${previewOrigin}/mcp-preview/chart.css'
      document.head.append(css)
    }
    const host=document.createElement('span')
    host.className='native';host.setAttribute('aria-hidden','true')
    canvas.replaceWith(host)
    const fail=()=>{host.hidden=true}
    import('${previewOrigin}/mcp-preview/chart.js').then(({mount})=>{
      if(host.isConnected)plot.dispose=mount(host,new TextEncoder().encode(file),fail,false,c.period)
    }).catch(fail)
  })
}
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',refresh)
function receive(data,source){
  if(source && !preview){preview=source;refresh()}
  if(choices || !data?.choices?.length)return
  choices=data.choices
  selected=choices[0]
  direct=data.direct
  const count=(n,forms)=>n+' '+forms[new Intl.PluralRules('ru').select(n)]
  summary=data.columns ? count(data.rows,{one:"строка",few:"строки",many:"строк"})+", "+count(data.columns,{one:"столбец",few:"столбца",many:"столбцов"}) : [
    count(data.y.length,{one:'ряд',few:'ряда',many:'рядов'}),
    count(data.rows,data.yearly?{one:'год',few:'года',many:'лет'}:data.timeline?{one:'дата',few:'даты',many:'дат'}:{one:'строка',few:'строки',many:'строк'}),
    count(data.observations,{one:'значение',few:'значения',many:'значений'})
  ].join(', ')
  if(data.focus)summary+='. '+data.focus
  if(data.warnings?.length){el('#note').hidden=false;el('#note').textContent=data.warnings.join(' ')}
  form.hidden=false
  renderStep(direct)
}
back.onclick=()=>{renderStep(false);heading.focus()}
function renderStep(next){
  accents=next
  back.hidden=!accents||direct
  heading.textContent=accents?'На чём сделать акцент?':'Как визуализировать данные?'
  el('#summary').textContent=accents?selected.title:summary
  custom.placeholder=accents?'Что выделить на графике?':'Как показать данные?'
  custom.value=''
  statusLine.textContent=''
  el('#note').hidden=(!direct && accents)||!el('#note').textContent
  el('#items').replaceChildren()
  plots.forEach(p=>p.dispose?.())
  plots.length=0
  const delegate={delegate:true,title:'Оформить на усмотрение модели',detail:'Модель сама выберет, что выделить на этом графике.'}
  const options=accents?[{title:'Без дополнительных акцентов',detail:'Показать все данные равнозначно.'},...selected.accents,delegate]:choices
  const initial=accents?0:choices.indexOf(selected)
  ;[...options,{title:'Свой вариант',detail:''}].forEach((c,i)=>{
    const label=document.createElement('label'), radio=document.createElement('input'), text=document.createElement('span')
    radio.type='radio';radio.name='choice';radio.checked=i===initial
    // A composition can contain editor buttons before the radio in DOM order.
    radio.id='choice-'+i;label.htmlFor=radio.id
    const title=document.createElement('strong'), detail=document.createElement('small')
    title.textContent=c.title
    detail.textContent=c.detail
    if(!accents && i===0 && choices.length>1){
      const badge=document.createElement('small')
      badge.className='recommend';badge.textContent='Рекомендуем'
      text.append(badge,title,detail)
    }else text.append(title,detail)
    if(i<options.length && c!==delegate){
      const canvas=document.createElement('canvas')
      canvas.width=300;canvas.height=132;canvas.hidden=true;canvas.setAttribute('aria-hidden','true')
      plots.push({canvas,c:accents?{...c,previewKey:c.previewKey??selected.previewKey,kind:selected.kind,transform:selected.transform}:c});label.append(canvas)
    }
    label.append(text,radio);el('#items').append(label)
    radio.onchange=()=>{
      active=options[i]
      if(!accents && active)selected=active
      custom.hidden=!!active;custom.required=!active
      submit.textContent=!active?'Отправить':!accents && selected.accents.length?'Продолжить':'Построить'
      if(!active)custom.focus()
    }
    if(i===initial)radio.onchange()
  })
  refresh()
}
function finish(ok){
  if(!pending)return
  clearTimeout(timer)
  statusLine.textContent=ok?'Выбор передан в чат.':'Отправьте в чат вручную — '+pending
  back.disabled=submit.disabled=ok
  form.querySelectorAll('input,textarea').forEach(field=>field.disabled=ok)
  pending=''
}
form.onsubmit=async event=>{
  event.preventDefault()
  if(pending || (!active && !custom.value.trim()))return
  if(active && !accents && selected.accents.length){renderStep(true);heading.focus();return}
  const number=choices.indexOf(selected)+1
  const chart='Виииз, построй по исходной таблице вариант №'+number+(selected.previewKey==null?' — '+selected.title:'')+'. '
  if(!active)pending=accents?chart+'Мой акцент — '+custom.value.trim():'Виииз, мой вариант — '+custom.value.trim()
  else if(accents && active.delegate)pending=chart+'Сохрани выбранный тип графика и самостоятельно выбери акценты по данным.'
  else if(accents){
    const index=selected.accents.indexOf(active)
    pending=chart+(index<0?'Без дополнительных акцентов.':'Акцент №'+(index+1)+(selected.previewKey==null?' — '+active.title:'')+'.')
  }else pending=chart.trim()
  form.querySelectorAll('input,textarea').forEach(field=>field.disabled=true)
  back.disabled=submit.disabled=true;statusLine.textContent='Передаём выбор…'
  timer=setTimeout(()=>finish(false),12000)
  if(window.openai?.sendFollowUpMessage){
    try{await window.openai.sendFollowUpMessage({prompt:pending});finish(true)}catch{finish(false)}
  }else send({id:++sequence,method:'ui/message',params:{role:'user',content:[{type:'text',text:pending}]}})
}
new ResizeObserver(()=>send({method:'ui/notifications/size-changed',params:{height:document.body.offsetHeight}})).observe(document.body)
window.addEventListener('message',e=>{
  if(e.source!==parent || e.data?.jsonrpc!=='2.0')return
  const {id,result,method,params,error}=e.data
  if(id===1 && result)send({method:'ui/notifications/initialized',params:{}})
  if(method==='ui/notifications/tool-result')receive(params?.structuredContent,params?._meta?.preview)
  if(id===sequence && pending)finish(!error && !result?.isError)
})
const globals=()=>{
  const meta=window.openai?.toolResponseMetadata
  receive(window.openai?.toolOutput,(meta?.mcp_tool_result??meta?.call_tool_result??meta)?.preview)
}
window.addEventListener('openai:set_globals',globals)
send({id:1,method:'ui/initialize',params:{appInfo:{name:'viiiz-choices',version:'1.4.0'},appCapabilities:{},protocolVersion:'2026-01-26'}})
globals()
</script></body></html>`
