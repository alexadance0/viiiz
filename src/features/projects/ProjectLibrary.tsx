import { useEffect, useState } from 'react'
import { FileChartColumn, MoreHorizontal } from 'lucide-react'
import type { SavedProjectInfo } from './storage'
import './ProjectLibrary.css'

interface Props {
  projects: SavedProjectInfo[]
  activeId?: string
  loading: boolean
  refresh(): Promise<void>
  open(id: string): Promise<void>
  create(): Promise<void>
  rename(id: string, name: string): Promise<void>
  duplicate(id: string): Promise<void>
  remove(id: string): Promise<void>
}

const plural = new Intl.PluralRules('ru-RU')
const countLabel = (value: number, one: string, few: string, many: string) => `${value.toLocaleString('ru-RU')} ${plural.select(value) === 'one' ? one : plural.select(value) === 'few' ? few : many}`

export function ProjectLibrary({ projects, activeId, loading, refresh, open, create, rename, duplicate, remove }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [action, setAction] = useState<{ kind: 'rename' | 'delete'; project: SavedProjectInfo } | null>(null)
  const [name, setName] = useState('')
  useEffect(() => {
    void refresh().catch((cause: unknown) => setError(failure(cause)))
  }, [])
  const failure = (cause: unknown) => cause instanceof DOMException ? 'Хранилище браузера недоступно. Проверьте настройки браузера и попробуйте ещё раз.' : cause instanceof Error ? cause.message : 'Не удалось выполнить действие. Попробуйте ещё раз.'
  const run = async (job: () => Promise<void>) => {
    setBusy(true); setError('')
    try { await job(); setAction(null) }
    catch (cause) { setError(failure(cause)) }
    finally { setBusy(false) }
  }
  const disabled = busy || loading
  return <main className="project-library" aria-labelledby="project-library-title">
    <header><h1 id="project-library-title">Мои проекты</h1><p>Сохраняются в этом браузере. Файл .viiiz можно перенести на другое устройство.</p></header>
    <div className="project-library-body">
      {error && <p className="project-library-error" role="alert">{error}</p>}
      {action ? action.kind === 'rename' ? <form className="project-library-form" onSubmit={(event) => { event.preventDefault(); void run(() => rename(action.project.id, name)) }}>
        <label>Название проекта<input autoFocus required maxLength={120} value={name} disabled={busy} onChange={(event) => setName(event.target.value)}/></label>
        <div><button type="button" className="button" disabled={busy} onClick={() => setAction(null)}>Отмена</button><button type="submit" className="button primary" disabled={busy || !name.trim()}>Сохранить название</button></div>
      </form> : <section className="project-library-confirm" aria-label="Удаление проекта"><h3>Удалить «{action.project.name}»?</h3><p>Проект исчезнет из этого браузера. Скачанные файлы .viiiz сохранятся.</p><div><button type="button" className="button" disabled={busy} onClick={() => setAction(null)}>Отмена</button><button type="button" className="button primary" disabled={busy} onClick={() => void run(() => remove(action.project.id))}>Удалить проект</button></div></section> : <>
        <div className="project-library-toolbar"><span>{projects.length ? countLabel(projects.length, 'проект', 'проекта', 'проектов') : 'Библиотека проектов'}</span><button type="button" className="button primary" disabled={disabled} onClick={() => void run(create)}>Новый проект</button></div>
        {loading && <p role="status">Загружаем проекты…</p>}
        {!loading && !error && !projects.length && <div className="project-library-empty"><FileChartColumn size={32}/><h3>Здесь будут ваши графики</h3><p>Добавьте данные в новый проект — он появится здесь автоматически.</p></div>}
        <div className="project-library-list">
          {projects.map((project) => <article key={project.id} className="saved-project" data-project-id={project.id}>
            <button type="button" className="saved-project-open" aria-label={`Открыть ${project.name}`} disabled={disabled} aria-current={activeId === project.id ? 'true' : undefined} onClick={() => void run(() => open(project.id))}>
              <span className="saved-project-thumbnail">{project.thumbnail?.startsWith('data:image/png;base64,') ? <img src={project.thumbnail} alt="" loading="lazy" decoding="async"/> : <FileChartColumn size={32}/>}</span>
              <span className="saved-project-description"><strong>{project.name}</strong><span>{countLabel(project.rows, 'строка', 'строки', 'строк')}{project.kind === 'composition' ? ' · Композиция' : ''}</span><time dateTime={project.updatedAt}>Сохранён {new Date(project.updatedAt).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>{activeId === project.id && <b className="saved-project-current">Последний открытый</b>}</span>
            </button>
            <div className="saved-project-menu"><button type="button" className="saved-project-more" aria-label={`Действия: ${project.name}`} popoverTarget={`project-actions-${project.id}`} disabled={disabled} onClick={(event) => {
              const bounds = event.currentTarget.getBoundingClientRect(), popup = event.currentTarget.nextElementSibling as HTMLElement
              popup.style.left = `${Math.max(12, Math.min(innerWidth - 182, bounds.right - 170))}px`
              popup.style.top = `${Math.min(innerHeight - 152, bounds.bottom + 4)}px`
            }}><MoreHorizontal size={20}/></button><div id={`project-actions-${project.id}`} popover="auto">
              <button type="button" disabled={disabled} onClick={(event) => { (event.currentTarget.closest('[popover]') as HTMLElement).hidePopover(); setName(project.name); setAction({ kind: 'rename', project }) }}>Переименовать</button>
              <button type="button" disabled={disabled} onClick={(event) => { (event.currentTarget.closest('[popover]') as HTMLElement).hidePopover(); void run(() => duplicate(project.id)) }}>Дублировать</button>
              <button type="button" disabled={disabled} onClick={(event) => { (event.currentTarget.closest('[popover]') as HTMLElement).hidePopover(); setAction({ kind: 'delete', project }) }}>Удалить…</button>
            </div></div>
          </article>)}
        </div>
      </>}
      {busy && <p role="status">Сохраняем…</p>}
    </div>
  </main>
}
