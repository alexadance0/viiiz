import { baseStyles, brandMark, footerStyles } from './card'
import { miniatures } from './miniatures'

export const choiceUri = 'ui://viiiz/choices-v4.html'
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
#items .reason{color:var(--ink);margin-top:4px}
:root{--accent:#0864ad}
@media(prefers-color-scheme:dark){:root{--accent:#8cc9ff}}
input{margin:0;accent-color:var(--accent);width:17px;height:17px;flex:none}
canvas{width:clamp(62px,17vw,100px);height:auto;flex:none}
#items label span{flex:1;min-width:0}
strong{display:block;font-weight:600;letter-spacing:-.012em}
small{display:block;font-size:13px;color:var(--muted);margin-top:2px;font-variant-numeric:tabular-nums}
small:empty,#status:empty{display:none}
#note,#status{margin:6px 20px 12px;color:var(--muted);font-size:12px;overflow-wrap:anywhere}
textarea{font:inherit;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:10px}
textarea{margin:8px 18px;width:calc(100% - 36px);resize:vertical}
textarea::placeholder{color:var(--muted)}
footer{margin-top:6px;flex-wrap:wrap}
#types:not([hidden]){display:flex;align-items:stretch;background:color-mix(in srgb,var(--ink) 7%,var(--paper));border-radius:11px;padding:3px;gap:2px;min-height:42px;max-width:100%}
#types label{display:flex;flex:1 1 auto;cursor:pointer;position:relative}
#types input{position:absolute;opacity:0;width:100%;height:100%;cursor:inherit}
#types span{flex:1;display:grid;place-items:center;text-align:center;padding:6px 12px;border-radius:8px;color:var(--muted);font:500 14px/1.2 system-ui;overflow-wrap:anywhere}
#types label:hover span{color:var(--ink)}
#types input:checked+span{background:var(--paper);color:var(--ink);box-shadow:0 1px 3px #0002,inset 0 0 0 1px #80808020}
#types input:focus-visible+span{outline:2px solid #1683b3;outline-offset:1px}
#types input:disabled{cursor:default}
#actions{margin-left:auto}
footer:has(#types:not([hidden])) #brand{margin-right:auto}
@media(max-width:620px){
  footer{padding:12px;gap:10px}
  #types{order:-1;width:100%}
  #types span{padding:7px 6px;font-size:13px}
  #brand svg{width:26px}
  #items label{gap:9px;padding:9px 7px}small{font-size:12px}
  #actions button{padding:10px 12px}
}
</style>
<body><h2>Что хотите показать?</h2><small id="summary"></small>
<form hidden>
<div id="items"></div>
<textarea hidden maxlength="600" aria-label="Свой вариант" placeholder="Что хотите показать?"></textarea>
<p id="note" hidden></p>
<p id="status" role="status"></p>
<footer>${brandMark}<strong>Виииз</strong></div>
<div id="types" role="radiogroup" aria-label="Тип графика"></div><div id="actions"><button>Построить</button></div></footer></form>
<script>
${miniatures}
const el=s=>document.querySelector(s), form=el('form'), types=el('#types'), custom=el('textarea'), statusLine=el('#status')
const send=msg=>parent.postMessage({jsonrpc:'2.0',...msg},'*')
let active, selected, choices, timer, pending, preview, sequence=2
const plots=[]
function refresh(){
  plots.forEach(({canvas,c})=>draw(canvas,c,c===active?selected.kind:c.charts[0].kind,preview))
}
function updateTypes(){
  types.replaceChildren()
  types.hidden=!active
  if(!active)return
  selected=active.charts.find(k=>k.kind===selected?.kind) ?? active.charts[0]
  for(const chart of active.charts){
    const label=document.createElement('label'), input=document.createElement('input'), text=document.createElement('span')
    input.type='radio';input.name='kind';input.value=chart.kind;input.checked=chart===selected
    input.onchange=()=>{selected=chart;refresh()}
    text.textContent=chart.label
    label.append(input,text);types.append(label)
  }
}
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',refresh)
function receive(data,source){
  if(source && !preview){preview=source;refresh()}
  if(choices || !data?.choices?.length)return
  choices=data.choices
  const count=(n,forms)=>n+' '+forms[new Intl.PluralRules('ru').select(n)]
  if(data.y && data.observations)el('#summary').textContent=[
    count(data.y.length,{one:'ряд',few:'ряда',many:'рядов'}),
    count(data.rows,data.yearly?{one:'год',few:'года',many:'лет'}:data.timeline?{one:'дата',few:'даты',many:'дат'}:{one:'строка',few:'строки',many:'строк'}),
    count(data.observations,{one:'значение',few:'значения',many:'значений'})
  ].join(' · ')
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
    if(c.reason){
      const badge=document.createElement('small'),reason=document.createElement('small')
      badge.className='recommend';badge.textContent='Рекомендуем'
      reason.className='reason';reason.textContent=c.reason
      text.append(badge,title,detail,reason)
    }else text.append(title,detail)
    if(c.charts){
      const canvas=document.createElement('canvas')
      canvas.width=300;canvas.height=132;canvas.hidden=true;canvas.setAttribute('aria-hidden','true')
      plots.push({canvas,c});label.append(canvas)
    }
    label.append(text,radio);el('#items').append(label)
    radio.onchange=()=>{
      active=choices[i]
      custom.hidden=!!active;custom.required=!active
      updateTypes()
      if(!active)custom.focus()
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
  form.querySelectorAll('input,textarea').forEach(field=>field.disabled=ok)
  pending=''
}
form.onsubmit=async event=>{
  event.preventDefault()
  if(pending || (!active && !custom.value.trim()))return
  pending=active?'Виииз, построй по исходной таблице вариант №'+(choices.indexOf(active)+1)+'. Тип графика — '+selected.label+'.':'Виииз, построй по исходной таблице. Мой вариант — '+custom.value.trim()
  form.querySelectorAll('input,textarea').forEach(field=>field.disabled=true)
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
send({id:1,method:'ui/initialize',params:{appInfo:{name:'viiiz-choices',version:'1.2.0'},appCapabilities:{},protocolVersion:'2026-01-26'}})
globals()
</script></body></html>`
