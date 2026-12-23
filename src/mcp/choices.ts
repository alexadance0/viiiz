export const choiceUri = 'ui://viiiz/choices-v1.html'
export const choiceHtml = `<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{color-scheme:light dark;--border:light-dark(#dddde4,#494951);--accent:light-dark(#6242bf,#bba4ff);--soft:light-dark(#f6f3ff,#29233c)}
*{box-sizing:border-box}body{margin:0;padding:16px;font:14px/1.4 system-ui;color:CanvasText;background:Canvas}
h2{font-size:18px;margin:0 0 12px}p{margin:5px 0 10px;overflow-wrap:anywhere}
label,button,select,textarea{font:inherit;cursor:pointer}
label{display:flex;gap:10px;align-items:flex-start;padding:11px;border:1px solid var(--border);border-radius:12px;margin:7px 0;overflow-wrap:anywhere}
label:has(:checked){background:var(--soft);border-color:var(--accent)}
input{accent-color:var(--accent);margin:4px 0}strong,small{display:block}small{opacity:.83;font-size:13px;margin-top:3px}
select,textarea{background:Canvas;color:inherit;width:100%;margin:7px 0 12px;padding:10px;border:1px solid var(--border);border-radius:9px}
textarea{resize:vertical;cursor:text}button{width:100%;padding:11px;border:0;border-radius:12px;background:CanvasText;color:Canvas;font-weight:600}
button:disabled{opacity:.55}#note{font-size:13px;border-left:3px solid #e6a439;padding-left:9px}#status{margin-bottom:0}
</style>
<body><h2>Что показать на графике?</h2>
<p id="note" hidden></p>
<form hidden>
<div id="items"></div>
<div id="type">Тип графика<select aria-label="Тип графика"></select></div>
<textarea hidden maxlength="600" aria-label="Свой вариант" placeholder="Например, сравнить два ряда и выделить период после 2020 года"></textarea>
<button>Построить график</button></form>
<p id="status" role="status">Анализируем данные…</p>
<script>
const el=s=>document.querySelector(s), form=el('form'), select=el('select'), custom=el('textarea'), statusLine=el('#status')
const send=msg=>parent.postMessage({jsonrpc:'2.0',...msg},'*')
let active, choices, timer, pending, sequence=2
function receive(data){
  if(choices || !data?.choices?.length)return
  choices=data.choices
  form.hidden=false
  statusLine.textContent=''
  if(data.warnings?.length){el('#note').hidden=false;el('#note').textContent=data.warnings.join(' ')}
  const options=[...choices,{title:'Свой вариант',detail:'Опишите идею или задайте другой тип графика'}]
  options.forEach((c,i)=>{
    const label=document.createElement('label'), radio=document.createElement('input'), text=document.createElement('span')
    radio.type='radio';radio.name='choice';radio.checked=i===0
    const title=document.createElement('strong'), detail=document.createElement('small')
    title.textContent=c.title;detail.textContent=c.detail
    text.append(title,detail);label.append(radio,text);el('#items').append(label)
    radio.onchange=()=>{
      active=choices[i]
      custom.hidden=!!active;custom.required=!active;el('#type').hidden=!active
      select.replaceChildren()
      if(active)active.charts.forEach(k=>select.add(new Option(k.label,k.kind)))
      else custom.focus()
    }
    if(!i)radio.onchange()
  })
}
function finish(ok){
  if(!pending)return
  clearTimeout(timer)
  statusLine.textContent=ok?'Выбор передан в чат.':'Отправьте в чат вручную — '+pending
  el('button').disabled=ok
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
  if(method==='ui/notifications/tool-result')receive(params?.structuredContent)
  if(id===sequence && pending)finish(!error && !result?.isError)
})
const globals=()=>receive(window.openai?.toolOutput)
window.addEventListener('openai:set_globals',globals)
send({id:1,method:'ui/initialize',params:{appInfo:{name:'viiiz-choices',version:'1.0.0'},appCapabilities:{},protocolVersion:'2026-01-26'}})
globals()
</script></body></html>`
