import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUpRight, Check, Copy } from 'lucide-react'
import { SiteHeader } from '../components/SiteHeader'
import { SiteFooter } from '../components/SiteFooter'
import { examples } from '../mcp/library/catalog'
import '../site.css'
import './mcp.css'

const endpoint = import.meta.env.VITE_MCP_URL || 'https://viiiz-git-codex-mcp-chart-creation-naum4.vercel.app/api/mcp'
const demo = [
  { id: 'peak-context', label: 'Первый запрос', prompt: 'Покажи инвестиции по регионам на одном графике. Выдели Север и подпиши его максимум.' },
  { id: 'markets', label: 'Правка в чате', prompt: 'Теперь покажи каждый регион отдельно. Сохрани общую шкалу и подпиши пики.' },
]
const { xLabel, yLabels, rows } = examples.find(e => e.id === demo[0].id)!.input
const sample = ['Инвестиции, млн. Источник — демонстрационные данные.', [xLabel, ...yLabels!].join('\t'),
  ...rows!.map(row => [row.x, ...row.values!].join('\t'))].join('\n')

function CopyButton({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState<'ready' | 'copied' | 'manual'>('ready')
  useEffect(() => {
    if (status !== 'copied') return
    const timeout = window.setTimeout(() => setStatus('ready'), 2200)
    return () => window.clearTimeout(timeout)
  }, [status])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('copied')
    } catch { setStatus('manual') }
  }
  return <div className="mcp-copy">
    <button onClick={copy} type="button" aria-live="polite">
      {status === 'copied' ? <><Check size={16}/>Скопировано</> : <><Copy size={16}/>{label}</>}
    </button>
    {status === 'manual' && <textarea readOnly aria-label="Скопируйте текст вручную" value={value}
      onFocus={event => event.currentTarget.select()} autoFocus/>}
  </div>
}

export default function McpPage() {
  const [step, setStep] = useState(0)
  const { id, prompt } = demo[step]
  useEffect(() => {
    const title = document.title
    document.title = 'Виииз в ChatGPT — подключение MCP'
    if (window.location.hash === '#connect') document.getElementById('connect')?.scrollIntoView()
    else window.scrollTo(0, 0)
    return () => { document.title = title }
  }, [])

  return <div className="mcp-page" id="top">
    <SiteHeader/>
    <main className="site-list-main">
      <section className="mcp-intro">
        <header className="site-list-heading">
          <h1>Графики Виииз<br/>в ChatGPT</h1>
          <p>MCP связывает ChatGPT с редактором Виииз. Вы можете строить и менять графики прямо в чате.</p>
          <p>Пришлите таблицу и опишите задачу. Если не знаете, что показать, Виииз предложит несколько вариантов с миниатюрами.</p>
          <a className="site-button dark" href="#connect">Как подключить <ArrowDown size={18}/></a>
        </header>
        <div className="mcp-demo">
          <div className="mcp-switch" role="group" aria-label="Пример диалога">
            {demo.map((item, index) => <button key={item.id} aria-pressed={index===step}
              onClick={()=>setStep(index)}>{item.label}</button>)}
          </div>
          <div aria-live="polite">
            <p>{prompt}</p>
            <img src={'/examples/'+id+'.png'} alt={examples.find(e=>e.id===id)!.title}/>
          </div>
          <div className="mcp-tools">
            <CopyButton key={id} label={step ? 'Скопировать правку' : 'Скопировать запрос'} value={step ? prompt : prompt+'\n\n'+sample}/>
            <a href={'/editor?example='+id} target="_blank" rel="noopener">Открыть в Виииз <ArrowUpRight size={16}/></a>
          </div>
        </div>
      </section>

      <section id="connect" className="mcp-section">
        <h2>Как подключить</h2>
        <div>
          <ol>
            <li><h3>Добавьте сервер в ChatGPT</h3>
              <p>Откройте <a href="https://chatgpt.com/plugins" target="_blank" rel="noopener">Плагины ChatGPT ↗</a>, нажмите «+» и выберите «Добавить пользовательский сервер MCP».</p>
            </li>
            <li><h3>Укажите адрес сервера</h3>
              <p>Введите название «Виииз». В разделе «Подключение» выберите «URL-адрес сервера» и вставьте адрес тестового сервера.</p>
              <div className="mcp-address"><code>{endpoint}</code><CopyButton value={endpoint} label="Скопировать адрес"/></div>
              <p>В поле «Аутентификация» выберите <b>«Без аутентификации»</b>. Прочитайте предупреждение и, если согласны, создайте плагин. Установите его, если ChatGPT предложит это сделать.</p>
            </li>
            <li><h3>Позовите Виииз в чате</h3>
              <p>В новом чате наберите <b>@</b> и выберите «Виииз». Вставьте свою таблицу или скопируйте пример с данными и отправьте его.</p>
              <CopyButton label="Скопировать первый запрос с данными" value={demo[0].prompt+'\n\n'+sample}/>
            </li>
          </ol>
          <p className="mcp-help">Нет кнопки добавления? Проверьте доступ к пользовательским MCP-серверам в вашем рабочем пространстве. <a target="_blank" rel="noopener" href="https://developers.openai.com/api/docs/guides/custom-mcp-server">Инструкция OpenAI ↗</a></p>
        </div>
      </section>
      <section className="mcp-section">
        <h2>Как продолжить работу</h2>
        <div>
          <p>Попросите изменить график в том же чате. Например, «Выдели три самых больших значения» или «Подпиши только первую и последнюю точки».</p>
          <p>Для ручных правок нажмите «Открыть в Виииз» в карточке. Изменения в браузере не передаются обратно в чат.</p>
          <p>Проект с таблицей хранится на сервере 7 дней после последней правки в чате. Чтобы оставить копию, нажмите «Скачать .viiiz». Не отправляйте конфиденциальные данные.</p>
        </div>
      </section>
    </main>
    <SiteFooter/>
  </div>
}
