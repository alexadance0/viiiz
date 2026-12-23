import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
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
      <header className="site-list-heading">
        <h1>Виииз MCP</h1>
        <p>Подключите Виииз к ИИ-ассистенту, чтобы строить и редактировать графики прямо в чате. Отправьте таблицу, выберите один из предложенных вариантов и уточните детали сообщением. Готовый проект можно открыть в редакторе Виииз.</p>
      </header>
      <section id="connect" className="mcp-section">
        <div>
          <h2>Как подключить</h2>
          <div className="mcp-clients" role="group" aria-label="Выберите ассистента">
            {clients.map(name => <button key={name} type="button" aria-pressed={client === name}
              aria-controls="mcp-guide" onClick={() => setClient(name)}>{name}</button>)}
          </div>
        </div>
        <div id="mcp-guide" aria-label={client} role="region">
          <Instructions key={client} client={client} />
          <p>Вы подключаетесь к тестовому серверу. Проект с таблицей хранится 7 дней после последней правки в чате. Не отправляйте конфиденциальные данные.</p>
        </div>
      </section>
      <section className="mcp-examples">
        <h2>Примеры с промптами</h2>
        <div className="mcp-slides" aria-hidden="true">
          {[1, 2, 3].map(n => <div key={n}>Скоро</div>)}
        </div>
      </section>
    </main>
    <SiteFooter />
  </div>
}
