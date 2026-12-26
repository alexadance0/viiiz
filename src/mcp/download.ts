import { baseStyles, brandMark, footerStyles } from './card'
const domain = process.env.VERCEL_ENV === 'production' ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_BRANCH_URL
export const previewOrigin = domain && /^[a-z0-9.-]+$/i.test(domain) ? 'https://' + domain : 'http://127.0.0.1:5175'
// The template is static. Project data arrives only through the host bridge.
export const downloadUri = 'ui://viiiz/download-v7.html'
export const downloadMime = 'text/html;profile=mcp-app'
export const downloadHtml = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="${previewOrigin}/mcp-preview/chart.css">
<style>
${baseStyles}#preview{position:relative;overflow:hidden;background:white;color:#202027;color-scheme:light;height:112px}
#preview[aria-busy=true]:after{content:'Готовим график…';position:absolute;inset:0;display:grid;place-items:center;background:white;color:#62626a}
#preview.failed{height:auto!important;padding:24px 18px;font-size:15px;overflow-wrap:anywhere}
#preview.failed:after{display:block;content:'Предпросмотр недоступен';font-size:13px;color:#65656f;margin-top:4px}
${footerStyles}@media(max-width:530px){
  #actions:has(#open:not([hidden])) #download{width:42px;padding:0}
  #actions:has(#open:not([hidden])) #download span{display:none}
  footer{padding:12px;flex-wrap:wrap}
}
@media(max-width:385px){
  #actions{width:100%}#actions #open,#actions:has(#open[hidden]) #download{flex:1}
  #brand>svg{width:26px}#brand>div{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
}
#ideas:not(:empty){display:flex;gap:8px;flex-wrap:wrap;padding:0 16px 14px}
#ideas button{max-width:100%;overflow-wrap:anywhere;text-align:left;font:inherit;font-size:13px;border:1px solid var(--line);border-radius:16px;background:transparent;color:var(--ink);padding:6px 12px;cursor:pointer}
#ideas button:hover{border-color:currentColor}
</style></head>
<body><div id="preview" role="img" aria-busy="true" aria-label="График Виииз"></div>
<footer>
${brandMark}<div><strong>Виииз</strong><small id="status" role="status">Подготовка проекта…</small></div></div>
<div id="actions">
<button id="download" aria-label="Скачать .viiiz" title="Скачать .viiiz" disabled><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg><span>Скачать .viiiz</span></button>
<button id="open" hidden>Открыть в Виииз<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13"/></svg></button>
</div>
</footer><div id="ideas" role="group" aria-label="Идеи для графика"></div><script>
const button = document.getElementById('download')
const editor = document.getElementById('open')
const info = document.getElementById('status')
const send = message => parent.postMessage({jsonrpc:'2.0', ...message}, '*')
const preview = document.getElementById('preview')
let dispose
async function render(bytes,title,key) {
  preview.className = ''
  preview.setAttribute('aria-busy','true')
  preview.setAttribute('aria-label',title)
  function fail() {
    if (current !== key) return
    dispose?.()
    dispose = undefined
    preview.removeAttribute('aria-busy')
    preview.className = 'failed'
    preview.textContent = title
  }
  try {
    const { mount } = await import('${previewOrigin}/mcp-preview/chart.js')
    if (current === key) dispose = mount(preview,bytes,fail)
  } catch { fail() }
}
let hostDownload = false
let current
let nextId = 2
let openId
const ideas = document.getElementById('ideas')
let pending
function finishIdea(id,ok){
  if(!pending || pending.id!==id)return
  clearTimeout(pending.timer)
  if(ok)ideas.replaceChildren()
  else for(const item of ideas.children)item.disabled=false
  info.textContent=ok?'Запрос передан в чат':'Отправьте в чат вручную. '+pending.prompt
  pending=undefined
  resize()
}
function offer(data){
  if(!data.revision || !Array.isArray(data.suggestions))return
  for(const label of data.suggestions.slice(0,3)){
    if(typeof label!=='string' || !label.trim())continue
    const chip=document.createElement('button')
    chip.textContent=label
    chip.onclick=async()=>{
      if(pending)return
      const id=nextId++
      const prompt='Виииз, обнови этот график (версия '+data.revision+'). '+label+'\\nСохрани исходные данные и настройки, которых не касается запрос.'
      pending={id,prompt,timer:setTimeout(()=>finishIdea(id,false),12000)}
      for(const item of ideas.children)item.disabled=true
      if(window.openai?.sendFollowUpMessage){
        try{await window.openai.sendFollowUpMessage({prompt});finishIdea(id,true)}catch{finishIdea(id,false)}
      }else send({id,method:'ui/message',params:{role:'user',content:[{type:'text',text:prompt}]}})
    }
    ideas.append(chip)
  }
}
function resize() {
  send({method:'ui/notifications/size-changed',params:{height:document.body.offsetHeight}})
}
async function receive(result) {
  const data = result?._meta?.viiiz ?? result?.viiiz
  if (!data) return
  const cardKey = JSON.stringify([data.sha256,data.revision,data.suggestions])
  if (current === cardKey) return
  const {blob,filename,sha256,title} = data
  if(pending)clearTimeout(pending.timer)
  pending=undefined
  ideas.replaceChildren()
  current = cardKey
  dispose?.()
  dispose = undefined
  preview.replaceChildren()
  preview.hidden = true
  editor.hidden = true
  button.disabled = true
  try {
    if (!/^chart-[a-f0-9-]+[.]viiiz$/.test(filename)) throw Error()
    const bytes = Uint8Array.from(atob(blob), c => c.charCodeAt(0))
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    if (current !== cardKey) return
    if (Array.from(hash, b => b.toString(16).padStart(2,'0')).join('') !== sha256) throw Error()
    preview.hidden = false
    offer(data)
    void render(bytes,title,cardKey)
    info.textContent = (data.revision ? 'Версия ' + data.revision + ' · ' : '') + (bytes.length/1024).toLocaleString('ru',{maximumFractionDigits:1}) + ' КБ'
    button.onclick = () => {
      if (hostDownload) {
        const resource = {uri:'file:///'+filename,mimeType:'application/octet-stream',blob}
        send({id:nextId++,method:'ui/download-file',params:{contents:[{type:'resource',resource}]}})
      } else {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}))
        link.download = filename
        document.body.append(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(link.href),60000)
      }
    }
    if (/^(?:[a-f0-9]{64}|[a-f0-9]{128})$/.test(data.openKey)) {
      editor.hidden = false
      editor.disabled = false
      editor.onclick = async () => {
        try {
          editor.disabled = true
          const response = await fetch('${previewOrigin}/api/snapshot?issue', {
            method:'POST', headers:{Authorization:'Bearer ' + data.openKey}, credentials:'omit',
            redirect:'error', signal:AbortSignal.timeout(20000)
          })
          if (current !== cardKey) return
          if (response.status === 404) {
            info.textContent = 'Срок открытия истёк. Скачайте проект.'
            return
          }
          const ticket = await response.text()
          if (!response.ok || !/^(?:[a-f0-9]{64}|[a-f0-9]{236})$/.test(ticket)) throw Error()
          const href = '${previewOrigin}/editor#viiiz=' + ticket
          if (window.openai?.openExternal) await window.openai.openExternal({href, redirectUrl:false})
          else if (parent !== window) {
            openId = nextId++
            send({id:openId,method:'ui/open-link',params:{url:href}})
          } else window.open(href,'_blank','noopener,noreferrer')
        } catch { info.textContent = 'Не удалось открыть редактор. Попробуйте ещё раз.' }
        finally { editor.disabled = false }
      }
    }
    button.disabled = false
  } catch {
    info.textContent = 'Не удалось проверить файл. Создайте проект ещё раз.'
  }
  resize()
}
function globals() {
  const meta = window.openai?.toolResponseMetadata
  receive(meta?.mcp_tool_result ?? meta?.call_tool_result ?? meta)
}
new ResizeObserver(resize).observe(document.body)
window.addEventListener('openai:set_globals',globals)
window.addEventListener('message', event => {
  if (event.source !== parent || event.data?.jsonrpc !== '2.0') return
  const {method,params,id,result,error} = event.data
  if (pending && id===pending.id) return finishIdea(id,!error && !result?.isError)
  if (id === 1 && result) {
    hostDownload = !!result.hostCapabilities?.downloadFile
    send({method:'ui/notifications/initialized',params:{}})
    resize()
  } else if (method === 'ui/notifications/tool-result') receive(params)
  else if (id >= 2 && (error || result?.isError)) {
    if (id === openId) {
      info.textContent = 'Не удалось открыть редактор. Попробуйте ещё раз.'
      return
    }
    hostDownload = false
    info.textContent = 'Скачивание не выполнено. Попробуйте ещё раз.'
  }
})
send({id:1,method:'ui/initialize',params:{appInfo:{name:'viiiz',version:'1.7.0'},appCapabilities:{},protocolVersion:'2026-01-26'}})
globals()
</script></body></html>`
