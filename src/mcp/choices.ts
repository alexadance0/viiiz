import { baseStyles, brandMark, footerStyles } from './card'
import { miniatures } from './miniatures'

export const choiceUri = 'ui://viiiz/choices-v2.html'
export const choiceHtml = `<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
${baseStyles}
${footerStyles}
h2{font-size:18px;line-height:1.25;letter-spacing:-.025em;margin:18px 18px 10px}
#items{padding:0 10px}
label{cursor:pointer;display:flex;align-items:center;gap:15px;min-height:44px;padding:10px;border-radius:10px;overflow-wrap:anywhere}
label:hover{background:color-mix(in srgb,var(--ink) 4%,var(--paper))}
label:has(:checked){background:color-mix(in srgb,var(--ink) 7%,var(--paper))}
input{margin:0;accent-color:var(--ink);width:17px;height:17px;flex:none}
canvas{width:clamp(62px,17vw,100px);height:auto;flex:none}
label span{flex:1;min-width:0}
strong{display:block;font-weight:600;letter-spacing:-.012em}
small{display:block;font-size:13px;color:var(--muted);margin-top:2px;font-variant-numeric:tabular-nums}
small:empty,#status:empty{display:none}
#note,#status{margin:6px 20px 12px;color:var(--muted);font-size:12px;overflow-wrap:anywhere}
select,textarea{font:inherit;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:10px}
textarea{margin:8px 18px;width:calc(100% - 36px);resize:vertical}
textarea::placeholder{color:var(--muted)}
select{min-height:42px;cursor:pointer;min-width:0;text-overflow:ellipsis}
footer{margin-top:6px;flex-wrap:wrap}
#actions{min-width:0;max-width:100%}
@media(max-width:500px){
  footer{padding:12px}#brand svg{width:25px}#brand strong{display:none}
  label{gap:9px;padding:9px 7px}small{font-size:12px}
  #actions{flex:1;justify-content:flex-end}
  #actions button{padding:10px 12px}
}
@media(max-width:365px){#brand{display:none}#actions select{flex:1}#actions button:only-child{width:100%}}
</style>
<body><h2>Варианты визуализации</h2>
<form hidden>
<div id="items"></div>
<textarea hidden maxlength="600" aria-label="Свой вариант" placeholder="Что хотите показать?"></textarea>
<p id="note" hidden></p>
<p id="status" role="status"></p>
<footer>${brandMark}<strong>Виииз</strong></div>
<div id="actions"><select aria-label="Тип графика"></select><button>Построить</button></div></footer></form>
<script>
${miniatures}
const el=s=>document.querySelector(s), form=el('form'), select=el('select'), custom=el('textarea'), statusLine=el('#status')
const send=msg=>parent.postMessage({jsonrpc:'2.0',...msg},'*')
let active, choices, timer, pending, preview, sequence=2
const plots=[]
function refresh(){
  plots.forEach(({canvas,c})=>draw(canvas,c,c===active?select.value:c.charts[0].kind,preview))
}
select.onchange=refresh
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',refresh)
function receive(data,source){
  if(source && !preview){preview=source;refresh()}
  if(choices || !data?.choices?.length)return
  choices=data.choices
  form.hidden=false
  statusLine.textContent=''
  if(data.warnings?.length){el('#note').hidden=false;el('#note').textContent=data.warnings.join(' ')}
  const options=[...choices,{title:'Свой вариант',detail:''}]
  options.forEach((c,i)=>{
    const label=document.createElement('label'), radio=document.createElement('input'), text=document.createElement('span')
    radio.type='radio';radio.name='choice';radio.checked=i===0
    const title=document.createElement('strong'), detail=document.createElement('small')
    title.textContent=c.title
    detail.textContent=c.detail
    text.append(title,detail)
    if(c.charts){
      const canvas=document.createElement('canvas')
      canvas.width=300;canvas.height=132;canvas.hidden=true;canvas.setAttribute('aria-hidden','true')
      plots.push({canvas,c});label.append(canvas)
    }
    label.append(text,radio);el('#items').append(label)
    radio.onchange=()=>{
      active=choices[i]
      custom.hidden=!!active;custom.required=!active;select.hidden=!active
      select.replaceChildren()
      if(active)active.charts.forEach(k=>select.add(new Option(k.label,k.kind)))
      else custom.focus()
      refresh()
    }
    if(!i)radio.onchange()
  })
  refresh()
}
function finish(ok){
  if(!pending)return
  clearTimeout(timer)
  statusLine.textContent=ok?'Выбор передан в чат.':'Отправьте в чат вручную — '+pending
  el('button').disabled=ok
  if(ok) form.querySelectorAll('input,select,textarea').forEach(field=>field.disabled=true)
  pending=''
}
form.onsubmit=async event=>{
  event.preventDefault()
  if(pending || (!active && !custom.value.trim()))return
  pending=active?'Виииз, построй по исходной таблице вариант №'+(choices.indexOf(active)+1)+'. Тип графика — '+select.selectedOptions[0].text+'.':'Виииз, построй по исходной таблице. Мой вариант — '+custom.value.trim()
  el('button').disabled=true;statusLine.textContent='Передаём выбор…'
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
send({id:1,method:'ui/initialize',params:{appInfo:{name:'viiiz-choices',version:'1.0.0'},appCapabilities:{},protocolVersion:'2026-01-26'}})
globals()
</script></body></html>`
