import { useEffect, useRef, useState } from 'react'
import { parseProject, type EditorProject } from './project'
import { clearActiveProject, loadSession, projectInfo, projectName, saveProject, saveProjectPreview, type SavedProject, type SavedProjectInfo } from './storage'

export function useProjectAutosave(project: EditorProject | null, restore: (project: EditorProject) => void, reset: () => void, thumbnail: () => Promise<string | undefined>) {
  const [example] = useState(() => typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('example'))
  const [snapshotKey] = useState(() => typeof window !== 'undefined' && window.location.hash.startsWith('#viiiz=') ? window.location.hash.slice(7) : null)
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [active, setActive] = useState<SavedProjectInfo | null>(null)
  const current = useRef(project); current.current = project
  const callbacks = useRef({ restore, reset, thumbnail }); callbacks.current = { restore, reset, thumbnail }
  const info = useRef<SavedProjectInfo | undefined>(undefined)
  const saved = useRef<EditorProject | null>(null)
  const inFlight = useRef<{ snapshot: EditorProject; promise: Promise<SavedProject> } | null>(null)
  const mounted = useRef(true)
  const previewed = useRef<EditorProject | null>(null)
  const flush = useRef<() => Promise<SavedProject | undefined>>(async () => undefined)

  flush.current = () => {
    const snapshot = current.current
    if (!snapshot) return Promise.resolve(undefined)
    if (snapshot === saved.current && info.current) return Promise.resolve({ project: snapshot, info: info.current })
    if (snapshot === inFlight.current?.snapshot) return inFlight.current.promise
    const metadata = projectInfo(snapshot, info.current)
    info.current = metadata
    if (mounted.current) setStatus('Сохраняем…')
    const promise = saveProject(snapshot, metadata).then((result) => {
      if (current.current === snapshot && info.current?.id === metadata.id) {
        saved.current = snapshot; info.current = metadata
        if (mounted.current) { setActive(metadata); setStatus('Сохранено в браузере'); setError('') }
      }
      return result
    }).catch((cause: unknown) => {
      if (mounted.current) { setStatus('Не сохранено'); setError('Автосохранение недоступно. Скачайте файл проекта, чтобы сохранить работу.') }
      throw cause
    }).finally(() => { if (inFlight.current?.snapshot === snapshot) inFlight.current = null })
    inFlight.current = { snapshot, promise }
    return promise
  }
  const requestSave = () => { void flush.current().catch(() => {}) }
  useEffect(() => {
    mounted.current = true
    let alive = true
    if (example !== null && snapshotKey === null) {
      const controller = new AbortController()
      const loadExample = async () => {
        if (!/^[a-z0-9-]{1,64}$/.test(example)) throw Error()
        const response = await fetch('/examples/' + example + '.viiiz', { signal: controller.signal, redirect: 'error' })
        if (!response.ok) throw Error()
        const snapshot = parseProject(await response.text())
        if (!alive) return
        await openProject(snapshot)
        if (alive) window.history.replaceState(window.history.state, '', window.location.pathname)
      }
      void loadExample().catch(() => {
        if (alive) setError('Не удалось открыть пример. Вернитесь в галерею и попробуйте ещё раз.')
      }).finally(() => { if (alive) setReady(true) })
      return () => { alive = false; mounted.current = false; controller.abort(); requestSave() }
    }
    if (snapshotKey !== null) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), 30000)
      const openSnapshot = async () => {
        if (!/^(?:[a-f0-9]{64}|[a-f0-9]{236})$/.test(snapshotKey)) throw Error()
        // Let StrictMode dispose the first mount before consuming a one-time ticket.
        await Promise.resolve()
        if (!alive) return
        const response = await fetch('/api/snapshot', {
          method: 'POST', headers: { Authorization: 'Bearer ' + snapshotKey }, signal: controller.signal,
          redirect: 'error', cache: 'no-store',
        })
        if (!response.ok) throw Error()
        const snapshot = parseProject(await response.text())
        if (alive) await openProject(snapshot)
      }
      void openSnapshot().catch(() => {
        if (alive) setError('Не удалось открыть график из чата. Ссылка одноразовая и действует 10 минут. Снова нажмите «Открыть в Виииз» в карточке.')
      }).finally(() => { clearTimeout(timeout); if (alive) setReady(true) })
      return () => { alive = false; mounted.current = false; clearTimeout(timeout); controller.abort(); requestSave() }
    }
    void loadSession().then((session) => {
      if (!alive || !session || current.current) return
      info.current = session.info; setActive(session.info)
      callbacks.current.restore({ ...session.project, name: session.info.name }); setStatus('Восстановлено из браузера')
    }).catch(() => {
      if (alive) setError('Не удалось восстановить автосохранение. Откройте файл проекта или начните новый.')
    }).finally(() => { if (alive) setReady(true) })
    return () => { alive = false; mounted.current = false; requestSave() }
  }, [])
  useEffect(() => {
    if (!ready || !project) return
    setStatus('Изменения не сохранены')
    const timer = window.setTimeout(requestSave, 500)
    return () => clearTimeout(timer)
  }, [project, ready])
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') requestSave() }
    window.addEventListener('pagehide', requestSave)
    document.addEventListener('visibilitychange', hide)
    return () => { window.removeEventListener('pagehide', requestSave); document.removeEventListener('visibilitychange', hide) }
  }, [])

  const preserveCurrent = async () => {
    const stored = await flush.current()
    if (stored && previewed.current !== stored.project) {
      try {
        const preview = await callbacks.current.thumbnail()
        if (preview && current.current === stored.project && info.current?.id === stored.info.id) {
          const metadata = await saveProjectPreview(stored.info, preview, true)
          if (metadata && current.current === stored.project && info.current?.id === stored.info.id) {
            info.current = metadata; previewed.current = stored.project; setActive(metadata)
            return { ...stored, info: metadata }
          }
        }
      } catch { /* A missing preview must not block access to saved projects. */ }
    }
    return stored
  }
  const openProject = async (snapshot: EditorProject, metadata?: SavedProjectInfo) => {
    await preserveCurrent()
    if (!mounted.current) return
    const next = { ...snapshot, name: metadata?.name ?? projectName(snapshot) }
    const nextInfo = projectInfo(next, metadata)
    try { await saveProject(next, nextInfo); saved.current = next; setError(''); setStatus('Сохранено в браузере') }
    catch (cause) {
      if (metadata) throw cause
      saved.current = null; setError('Автосохранение недоступно. Скачайте файл проекта, чтобы сохранить работу.')
    }
    info.current = nextInfo; current.current = next; previewed.current = null; setActive(nextInfo)
    callbacks.current.restore(next)
  }
  const createNew = async () => {
    const stored = await preserveCurrent()
    try { await clearActiveProject() } catch (cause) { if (stored) throw cause }
    info.current = undefined; saved.current = null; current.current = null; setActive(null); setStatus(''); callbacks.current.reset()
  }
  return { ready, status, error, active, preserveCurrent, openProject, createNew }
}
