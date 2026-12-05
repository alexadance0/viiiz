import { validateProject, type EditorProject } from './project'

export interface SavedProjectInfo {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  rows: number
  kind: string
  thumbnail?: string
}
export interface SavedProject { info: SavedProjectInfo; project: EditorProject }
export const projectName = (project: EditorProject) => (project.name?.trim() || project.table.name).slice(0, 120)
export function projectInfo(project: EditorProject, previous?: SavedProjectInfo): SavedProjectInfo {
  return { id: previous?.id ?? crypto.randomUUID(), name: projectName(project), createdAt: previous?.createdAt ?? project.updatedAt, updatedAt: project.updatedAt, rows: project.table.rows.length, kind: project.multiplesMode ? 'composition' : project.config.kind, thumbnail: project.step !== 'source' && project.step !== 'data' && previous?.kind === (project.multiplesMode ? 'composition' : project.config.kind) ? previous.thumbnail : undefined }
}
export const hasProjectThumbnail = (info: SavedProjectInfo): info is SavedProjectInfo & { thumbnail: string } => info.thumbnail?.startsWith('data:image/png;base64,') ?? false

let connection: Promise<IDBDatabase> | undefined
let opened: IDBDatabase | undefined
function database() {
  if (!connection) connection = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('viiiz-projects', 2)
    request.onupgradeneeded = () => {
      const db = request.result, tx = request.transaction!
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects')
      if (!db.objectStoreNames.contains('library')) {
        const library = db.createObjectStore('library', { keyPath: 'id' }), projects = tx.objectStore('projects')
        const legacy = projects.get('draft')
        legacy.onsuccess = () => {
          if (!legacy.result) return
          try {
            const project = validateProject(legacy.result), info = projectInfo(project)
            library.put(info); projects.put(project, `project:${info.id}`); projects.put(info.id, 'active'); projects.delete('draft')
          } catch { tx.abort() }
        }
      }
    }
    request.onsuccess = () => {
      opened = request.result
      opened.onversionchange = () => { request.result.close(); connection = undefined; opened = undefined }
      resolve(request.result)
    }
    request.onerror = () => { connection = undefined; reject(request.error) }
    request.onblocked = () => { connection = undefined; reject(new Error('Хранилище занято другой вкладкой')) }
  })
  return connection
}
function transaction<T>(db: IDBDatabase, mode: IDBTransactionMode, run: (tx: IDBTransaction) => () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['projects', 'library'], mode), result = run(tx)
    tx.oncomplete = () => { try { resolve(result()) } catch (error) { reject(error) } }
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Не удалось сохранить проект'))
    if (mode === 'readwrite') tx.commit?.()
  })
}
export async function loadSavedProject(id: string): Promise<SavedProject> {
  return transaction(await database(), 'readonly', (tx) => {
    const info = tx.objectStore('library').get(id), project = tx.objectStore('projects').get(`project:${id}`)
    return () => {
      if (!info.result || !project.result) throw new Error('Проект уже удалён. Обновите список.')
      return { info: info.result as SavedProjectInfo, project: validateProject(project.result) }
    }
  })
}
export async function loadActiveProjectId(): Promise<string | undefined> {
  return transaction(await database(), 'readonly', (tx) => { const request = tx.objectStore('projects').get('active'); return () => request.result as string | undefined })
}
export async function loadSession(): Promise<SavedProject | null> {
  const id = await loadActiveProjectId()
  return id ? loadSavedProject(id) : null
}
export async function listProjects(): Promise<SavedProjectInfo[]> {
  return transaction(await database(), 'readonly', (tx) => { const request = tx.objectStore('library').getAll(); return () => (request.result as SavedProjectInfo[]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) })
}
export function saveProject(project: EditorProject, info: SavedProjectInfo, activate = true) {
  // Queue writes synchronously on pagehide so the last edit survives navigation.
  const write = (db: IDBDatabase) => transaction(db, 'readwrite', (tx) => {
    tx.objectStore('library').put(info); tx.objectStore('projects').put(project, `project:${info.id}`)
    if (activate) tx.objectStore('projects').put(info.id, 'active')
    return () => ({ info, project })
  })
  return opened ? write(opened) : database().then(write)
}
export async function deleteProject(id: string, active: boolean) {
  await transaction(await database(), 'readwrite', (tx) => {
    tx.objectStore('library').delete(id); tx.objectStore('projects').delete(`project:${id}`)
    if (active) tx.objectStore('projects').delete('active')
    return () => undefined
  })
}
export async function saveProjectPreview(info: SavedProjectInfo, thumbnail: string, replace = false) {
  const db = await database()
  // Keep the metadata read and preview write in one transaction so a
  // background render cannot restore a deleted or overwrite an edited project.
  return new Promise<SavedProjectInfo | undefined>((resolve, reject) => {
    const tx = db.transaction('library', 'readwrite')
    const store = tx.objectStore('library')
    const request = store.get(info.id)
    let result: SavedProjectInfo | undefined
    request.onsuccess = () => {
      const current = request.result as SavedProjectInfo | undefined
      if (!current || current.updatedAt !== info.updatedAt || current.kind !== info.kind) return
      if (hasProjectThumbnail(current) && !replace) { result = current; return }
      result = { ...current, thumbnail }
      store.put(result)
    }
    tx.oncomplete = () => resolve(result)
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Не удалось сохранить миниатюру'))
  })
}
export async function clearActiveProject() {
  await transaction(await database(), 'readwrite', (tx) => { tx.objectStore('projects').delete('active'); return () => undefined })
}
