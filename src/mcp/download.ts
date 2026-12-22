// The template is static. Project data arrives only through the host bridge.
export const downloadUri = 'ui://viiiz/download-v2.html'
export const downloadMime = 'text/html;profile=mcp-app'
export const downloadHtml = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{color-scheme:light dark;font:14px/1.45 system-ui,sans-serif}
body{margin:0;padding:16px}
main{display:flex;gap:14px;align-items:center;flex-wrap:wrap}
section{flex:1 1 155px;min-width:0}strong{display:block;overflow-wrap:anywhere;font-size:16px}
small{display:block;opacity:.72;font-size:13px;margin-top:3px}
button{border:0;border-radius:22px;background:CanvasText;color:Canvas;padding:11px 17px;font:inherit;font-weight:600;cursor:pointer}
button:disabled{opacity:.5;cursor:default}
svg{vertical-align:middle;margin-right:6px}
</style></head>
<body><main>
<section><strong id="title">Виииз</strong><small id="status" role="status">Подготовка проекта…</small></section>
<button disabled><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>Скачать .viiiz</button>
</main><script>
const button = document.querySelector('button')
const info = document.getElementById('status')
const send = message => parent.postMessage({jsonrpc:'2.0', ...message}, '*')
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
  button.disabled = true
  try {
    if (!/^chart-[a-f0-9-]+[.]viiiz$/.test(filename)) throw Error()
    const bytes = Uint8Array.from(atob(blob), c => c.charCodeAt(0))
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    if (current !== sha256) return
    if (Array.from(hash, b => b.toString(16).padStart(2,'0')).join('') !== sha256) throw Error()
    document.getElementById('title').textContent = title
    info.textContent = 'Проект Виииз · ' + (data.revision ? 'Версия ' + data.revision + ' · ' : '') + (bytes.length/1024).toLocaleString('ru',{maximumFractionDigits:1}) + ' КБ'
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
send({id:1,method:'ui/initialize',params:{appInfo:{name:'viiiz',version:'1.3.0'},appCapabilities:{},protocolVersion:'2026-01-26'}})
globals()
</script></body></html>`
