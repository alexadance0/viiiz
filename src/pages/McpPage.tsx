import { MobiusRibbon } from '../components/MobiusRibbon'
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Copy } from 'lucide-react'
import { SiteHeader } from '../components/SiteHeader'
import { SiteFooter } from '../components/SiteFooter'
import '../site.css'
import './mcp.css'

const endpoint = import.meta.env.VITE_MCP_URL || 'https://viiiz-git-codex-mcp-chart-creation-naum4.vercel.app/api/mcp'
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

const clients = ['ChatGPT', 'Claude', 'Gemini CLI', 'Другие'] as const
type Client = typeof clients[number]

function ServerAddress({ command = false }: { command?: boolean }) {
  const value = command ? 'gemini mcp add --transport http viiiz ' + endpoint : endpoint
  return <div className="mcp-address">
    <code>{value}</code>
    <CopyButton value={value} label={command ? 'Скопировать команду' : 'Скопировать адрес'} />
  </div>
}

function Instructions({ client }: { client: Client }) {
  switch (client) {
    case 'ChatGPT':
      return <>
        <ol>
          <li>Откройте <a href="https://chatgpt.com/plugins">Плагины ChatGPT ↗</a> в браузере. Нажмите «+» и выберите «Добавить пользовательский сервер MCP».</li>
          <li>Назовите плагин «Виииз». Выберите «URL-адрес сервера» и вставьте адрес.
            <ServerAddress />
          </li>
          <li>Выберите <strong>«Без аутентификации»</strong>. Прочитайте предупреждение и, если согласны, создайте и установите плагин.</li>
          <li>В новом чате наберите <strong>@</strong>, выберите «Виииз» и отправьте таблицу с описанием задачи.</li>
        </ol>
        <a href="https://developers.openai.com/api/docs/guides/custom-mcp-server">Инструкция OpenAI ↗</a>
      </>
    case 'Claude':
      return <>
        <ol>
          <li>В <a href="https://claude.ai">Claude ↗</a> откройте Connectors. Нажмите «+ Add» и выберите «Add custom connector». В рабочей команде может понадобиться помощь администратора.</li>
          <li>Вставьте адрес сервера и нажмите «Continue».
            <ServerAddress />
          </li>
          <li>Проверьте название «Виииз». В поле Sign-in method выберите <strong>No sign-in</strong> и нажмите «Add».</li>
          <li>В чате нажмите «+», откройте Connectors и включите Виииз. Пришлите данные и опишите задачу.</li>
        </ol>
        <a href="https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp">Инструкция Anthropic ↗</a>
      </>
    case 'Gemini CLI':
      return <>
        <ol>
          <li>Откройте терминал в папке проекта с установленным Gemini CLI. Эта инструкция предназначена для командной строки.</li>
          <li>Выполните команду, чтобы добавить Виииз в проект.
            <ServerAddress command />
          </li>
          <li>Запустите <code>gemini</code>. Введите <code>/mcp</code> и проверьте, что <strong>viiiz</strong> есть в списке подключённых серверов.</li>
          <li>Укажите файл с данными и попросите Gemini построить график с помощью Виииз.</li>
        </ol>
        <a href="https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md">Инструкция Google ↗</a>
      </>
    case 'Другие':
      return <ol>
        <li>Проверьте, поддерживает ли ваш ассистент удалённые серверы MCP с подключением по Streamable HTTP без авторизации.</li>
        <li>В настройках MCP добавьте сервер «Виииз» и укажите адрес.
          <ServerAddress />
        </li>
        <li>Выберите <strong>Streamable HTTP</strong> и отключите авторизацию для этого подключения. Сохраните настройки.</li>
        <li>Включите инструменты Виииз в чате. Передайте таблицу и опишите, что хотите показать на графике.</li>
      </ol>
  }
}

const examples = [
  ['peak-context', 'Покажи динамику инвестиций по регионам. Выдели Север и подпиши его пик.'],
  ['top-three', 'Покажи заказы по месяцам. Выдели зелёным три лучших месяца, сохрани календарный порядок.'],
  ['mirror', 'Сравни, чем отцы и матери занимаются с детьми. Расположи столбцы зеркально.'],
  ['markets', 'Разнеси регионы по отдельным графикам. Оставь общую шкалу и подпиши пики инвестиций.'],
  ['survey', 'Сравни частоту поиска по каналам. Покажи доли ответов на полосах от 0 до 100%.'],
] as const

function ExampleCarousel() {
  const [active, setActive] = useState(0)
  const start = useRef<number | null>(null)
  const count = examples.length
  const move = (delta: number) => setActive(index => (index + delta + count) % count)

  return <section className="mcp-examples" aria-label="Примеры работы" aria-roledescription="карусель"
    onKeyDown={event => {
      if (event.key === 'ArrowLeft') move(-1)
      if (event.key === 'ArrowRight') move(1)
    }}>
    <div className="mcp-carousel">
      <button type="button" aria-label="Предыдущий пример" onClick={() => move(-1)}><ChevronLeft /></button>
      <div className="mcp-slides"
        onTouchStart={event => { start.current = event.touches[0].clientX }}
        onTouchEnd={event => {
          if (start.current === null) return
          const delta = event.changedTouches[0].clientX - start.current
          if (Math.abs(delta) > 40) move(delta < 0 ? 1 : -1)
          start.current = null
        }}>
        {examples.map(([id, prompt], index) => {
          const distance = (index - active + count) % count
          const offset = distance > count / 2 ? Math.max(-2, distance - count) : Math.min(2, distance)
          return <figure key={id} data-offset={offset} aria-hidden={offset !== 0}>
            <img src={'/examples/' + id + '.png'} alt="" loading="lazy" draggable={false} />
            <figcaption><strong>@Виииз</strong> {prompt}</figcaption>
          </figure>
        })}
      </div>
      <button type="button" aria-label="Следующий пример" onClick={() => move(1)}><ChevronRight /></button>
    </div>
    <div className="mcp-status" aria-live="polite">{active + 1} из {count}. {examples[active][1]}</div>
  </section>
}

export default function McpPage() {
  const [client, setClient] = useState<Client>('ChatGPT')
  useEffect(() => {
    const title = document.title
    document.title = 'Виииз MCP — графики в чате с ИИ'
    if (window.location.hash === '#connect') document.getElementById('connect')?.scrollIntoView()
    else window.scrollTo(0, 0)
    return () => { document.title = title }
  }, [])

  return <div className="mcp-page" id="top">
    <SiteHeader />
    <main className="site-list-main">
      <header className="site-list-heading mcp-intro">
        <div>
          <h1>Виииз MCP</h1>
          <p>Подключите Виииз к ИИ-ассистенту, чтобы строить и редактировать графики прямо в чате.</p>
          <p>Отправьте таблицу, выберите один из предложенных вариантов и уточните детали сообщением. Готовый проект можно открыть в редакторе Виииз.</p>
        </div>
        <MobiusRibbon />
      </header>
      <section id="connect" className="mcp-section">
        <h2>Как подключить</h2>
        <div className="mcp-clients" role="group" aria-label="Выберите ассистента">
          {clients.map(name => <button key={name} type="button" aria-pressed={client === name}
            aria-controls="mcp-guide" onClick={() => setClient(name)}>{name}</button>)}
        </div>
        <div id="mcp-guide" aria-label={client} role="region">
          <Instructions key={client} client={client} />
          <p>Вы подключаетесь к тестовому серверу. Проект с таблицей хранится 7 дней после последней правки в чате. Не отправляйте конфиденциальные данные.</p>
        </div>
      </section>
      <ExampleCarousel />
    </main>
    <SiteFooter />
  </div>
}
