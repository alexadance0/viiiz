import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { FileChartColumn, MoreHorizontal } from 'lucide-react'
import { hasProjectThumbnail, type SavedProjectInfo } from './storage'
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
  const actionDialog = useRef<HTMLDialogElement>(null)
  const dialogOpen = action !== null
  useLayoutEffect(() => {
    const dialog = actionDialog.current
    if (dialogOpen) dialog?.showModal()
    else dialog?.close()
  }, [dialogOpen])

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
  const cancelAction = () => {
    if (busy) return
    setError('')
    setAction(null)
  }
  const openAction = (event: MouseEvent<HTMLButtonElement>, kind: 'rename' | 'delete', project: SavedProjectInfo) => {
    const popup = event.currentTarget.closest<HTMLElement>('[popover]')
    popup?.hidePopover()
    popup?.parentElement?.querySelector('button')?.focus({ preventScroll: true })
    setError('')
    setName(project.name)
    setAction({ kind, project })
  }
  return <main className="project-library site-list-main" aria-labelledby="project-library-title">
    <header className="site-list-heading"><h1 id="project-library-title">Мои проекты</h1><p>Сохраняются в этом браузере. Файл .viiiz можно перенести на другое устройство.</p></header>
    <div className="project-library-body">
      {error && !dialogOpen && <p className="project-library-error" role="alert">{error}</p>}
      <div className="project-library-toolbar"><span>{projects.length ? countLabel(projects.length, 'проект', 'проекта', 'проектов') : 'Библиотека проектов'}</span><button type="button" className="button primary" disabled={disabled} onClick={() => void run(create)}>Новый проект</button></div>
      {loading && <p role="status">Загружаем проекты…</p>}
      {!loading && !error && !projects.length && <div className="project-library-empty"><FileChartColumn size={32}/><h3>Здесь будут ваши графики</h3><p>Добавьте данные в новый проект — он появится здесь автоматически.</p></div>}
      <div className="project-library-list">
        {projects.map((project) => <article key={project.id} className="saved-project" data-project-id={project.id}>
          <button type="button" className="saved-project-open" aria-label={`Открыть ${project.name}`} disabled={disabled} aria-current={activeId === project.id ? 'true' : undefined} onClick={() => void run(() => open(project.id))}>
            <span className="saved-project-thumbnail">{hasProjectThumbnail(project) ? <img src={project.thumbnail} alt="" loading="lazy" decoding="async"/> : <FileChartColumn size={32}/>}</span>
            <span className="saved-project-description"><strong>{project.name}</strong><span>{countLabel(project.rows, 'строка', 'строки', 'строк')}{project.kind === 'composition' ? ' · Композиция' : ''}</span><time dateTime={project.updatedAt}>Сохранён {new Date(project.updatedAt).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>{activeId === project.id && <b className="saved-project-current">Последний открытый</b>}</span>
          </button>
          <div className="saved-project-menu"><button type="button" className="saved-project-more" aria-label={`Действия: ${project.name}`} popoverTarget={`project-actions-${project.id}`} disabled={disabled} onClick={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect(), popup = event.currentTarget.nextElementSibling as HTMLElement
            popup.style.left = `${Math.max(12, Math.min(innerWidth - 182, bounds.right - 170))}px`
            popup.style.top = `${Math.min(innerHeight - 152, bounds.bottom + 4)}px`
          }}><MoreHorizontal size={20}/></button><div id={`project-actions-${project.id}`} popover="auto">
            <button type="button" disabled={disabled} onClick={(event) => openAction(event, 'rename', project)}>Переименовать</button>
            <button type="button" disabled={disabled} onClick={(event) => { (event.currentTarget.closest('[popover]') as HTMLElement).hidePopover(); void run(() => duplicate(project.id)) }}>Дублировать</button>
            <button type="button" disabled={disabled} onClick={(event) => openAction(event, 'delete', project)}>Удалить</button>
          </div></div>
        </article>)}
      </div>
      {busy && !dialogOpen && <p role="status">Сохраняем…</p>}
    </div>
    <dialog ref={actionDialog} className="project-library-dialog" aria-labelledby="project-action-title" aria-describedby={action?.kind === 'delete' ? 'project-delete-description' : undefined} onCancel={(event) => {
      event.preventDefault()
      cancelAction()
    }}>
      {action && <form onSubmit={(event) => {
        event.preventDefault()
        if (busy) return
        if (action.kind === 'delete') void run(() => remove(action.project.id))
        else if (name.trim()) void run(() => rename(action.project.id, name))
      }}>
        {action.kind === 'rename' ? <>
          <h3 id="project-action-title">Переименовать проект</h3>
          <label>Название проекта<input required maxLength={120} value={name} disabled={busy} onChange={(event) => setName(event.target.value)}/></label>
        </> : <>
          <h3 id="project-action-title">Удалить «{action.project.name}»?</h3>
          <p id="project-delete-description">Проект исчезнет из этого браузера. Скачанные файлы .viiiz сохранятся.</p>
        </>}
        {error && <p className="project-library-error" role="alert">{error}</p>}
        <div>
          <button type="button" className="button" disabled={busy} onClick={cancelAction}>Отмена</button>
          <button type="submit" className="button primary" disabled={busy || (action.kind === 'rename' && !name.trim())}>{action.kind === 'rename' ? 'Сохранить название' : 'Удалить проект'}</button>
        </div>
      </form>}
    </dialog>
  </main>
}
