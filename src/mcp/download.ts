const domain = process.env.VERCEL_ENV === 'production' ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_BRANCH_URL
export const previewOrigin = domain && /^[a-z0-9.-]+$/i.test(domain) ? 'https://' + domain : 'http://127.0.0.1:5175'
// The template is static. Project data arrives only through the host bridge.
export const downloadUri = 'ui://viiiz/download-v3.html'
export const downloadMime = 'text/html;profile=mcp-app'
export const downloadHtml = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="${previewOrigin}/mcp-preview/chart.css">
<style>
:root{color-scheme:light dark;font:14px/1.4 system-ui,sans-serif;--ink:#202027;--muted:#64646d;--line:#e4e4e7;--paper:#fff}
@media(prefers-color-scheme:dark){:root{--ink:#f6f6f8;--muted:#bbbcc6;--line:#42424a;--paper:#242428}}
*{box-sizing:border-box}
body{margin:0;color:var(--ink);background:var(--paper)}
#preview{position:relative;overflow:hidden;background:white;color:#202027;color-scheme:light;height:112px}
#preview[aria-busy=true]:after{content:'Готовим график…';position:absolute;inset:0;display:grid;place-items:center;background:white;color:#62626a}
#preview.failed{height:auto!important;padding:24px 18px;font-size:15px;overflow-wrap:anywhere}
#preview.failed:after{display:block;content:'Предпросмотр недоступен';font-size:13px;color:#65656f;margin-top:4px}
footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-top:1px solid var(--line)}
#brand{display:flex;gap:9px;align-items:center;min-width:0}
#brand>svg{flex:none}
#brand strong{display:block;font-size:15px;font-weight:650;letter-spacing:-.02em}
#status{display:block;font-size:12px;line-height:1.5;color:var(--muted);font-variant-numeric:tabular-nums}
#download{display:inline-flex;align-items:center;justify-content:center;gap:8px;flex:none;border:0;border-radius:10px;background:var(--ink);color:var(--paper);min-height:42px;padding:10px 16px;font:600 14px/1.25 system-ui,sans-serif;cursor:pointer}
#download:hover{opacity:.86}
#download:focus-visible{outline:2px solid #1683b3;outline-offset:3px}
#download:disabled{opacity:.5;cursor:default}
@media(max-width:365px){footer{padding:12px;flex-wrap:wrap}#download{flex:1 0 auto}#brand>svg{display:none}}
</style></head>
<body><div id="preview" role="img" aria-busy="true" aria-label="График Виииз"></div>
<footer>
<div id="brand"><svg width="32" height="22" viewBox="0 0 89 39" fill="currentColor" aria-hidden="true"><path d="M0 0h11v39H0zm78 0h11v39H78zM0 39 33 0h14L14 39zm22 0L55 0h14L36 39zm22 0L77 0h12L58 39z"/></svg>
<div><strong>Виииз</strong><small id="status" role="status">Подготовка проекта…</small></div></div>
<button id="download" disabled><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>Скачать .viiiz</button>
</footer><script>
const button = document.getElementById('download')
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
function resize() {
  send({method:'ui/notifications/size-changed',params:{height:document.body.offsetHeight}})
}
async function receive(result) {
  const data = result?._meta?.viiiz ?? result?.viiiz
  if (!data || current === data.sha256) return
  const {blob,filename,sha256,title} = data
  current = sha256
  dispose?.()
  dispose = undefined
  preview.replaceChildren()
  preview.hidden = true
  button.disabled = true
  try {
    if (!/^chart-[a-f0-9-]+[.]viiiz$/.test(filename)) throw Error()
    const bytes = Uint8Array.from(atob(blob), c => c.charCodeAt(0))
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    if (current !== sha256) return
    if (Array.from(hash, b => b.toString(16).padStart(2,'0')).join('') !== sha256) throw Error()
    preview.hidden = false
    void render(bytes,title,sha256)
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
  if (id === 1 && result) {
    hostDownload = !!result.hostCapabilities?.downloadFile
    send({method:'ui/notifications/initialized',params:{}})
    resize()
  } else if (method === 'ui/notifications/tool-result') receive(params)
  else if (id >= 2 && (error || result?.isError)) {
    hostDownload = false
    info.textContent = 'Скачивание не выполнено. Попробуйте ещё раз.'
  }
})
send({id:1,method:'ui/initialize',params:{appInfo:{name:'viiiz',version:'1.4.0'},appCapabilities:{},protocolVersion:'2026-01-26'}})
globals()
</script></body></html>`
