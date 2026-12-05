import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { SiteHeader } from '../components/SiteHeader'
import { SiteFooter } from '../components/SiteFooter'
import { ProjectLibrary } from '../features/projects/ProjectLibrary'
import { clearActiveProject, deleteProject, hasProjectThumbnail, listProjects, loadActiveProjectId, loadSavedProject, projectInfo, saveProject, saveProjectPreview, type SavedProjectInfo } from '../features/projects/storage'
import '../site.css'

export function ProjectsPage() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<SavedProjectInfo[]>([])
  const [previews, setPreviews] = useState<Record<string, SavedProjectInfo>>({})
  const [activeId, setActiveId] = useState<string>()
  const [loading, setLoading] = useState(true)
  useEffect(() => { window.scrollTo(0, 0) }, [])
  useEffect(() => {
    const pending = projects.filter((project) => !hasProjectThumbnail(project))
    if (!pending.length) return
    const controller = new AbortController()
    const { signal } = controller
    void (async () => {
      const { renderProjectThumbnail } = await import('../features/projects/renderProjectThumbnail')
      for (const info of pending) {
        if (signal.aborted) return
        try {
          const saved = await loadSavedProject(info.id)
          const thumbnail = hasProjectThumbnail(saved.info)
            ? saved.info.thumbnail
            : await renderProjectThumbnail(saved.project, signal)
          if (signal.aborted || !thumbnail) continue
          const preview = await saveProjectPreview(saved.info, thumbnail)
          if (!signal.aborted && preview) setPreviews((current) => ({ ...current, [preview.id]: preview }))
        } catch { /* Keep the icon if the saved data cannot produce a chart. */ }
      }
    })().catch(() => {})
    return () => controller.abort()
  }, [projects])
  const refresh = async () => {
    setLoading(true)
    try {
      const [saved, active] = await Promise.all([listProjects(), loadActiveProjectId()])
      setPreviews({}); setProjects(saved); setActiveId(active)
    } finally { setLoading(false) }
  }
  const open = async (id: string) => {
    const saved = await loadSavedProject(id)
    await saveProject(saved.project, saved.info)
    navigate('/editor')
  }
  const create = async () => { await clearActiveProject(); navigate('/editor') }
  const rename = async (id: string, name: string) => {
    const trimmed = name.trim().slice(0, 120)
    if (!trimmed) throw new Error('Введите название проекта')
    const saved = await loadSavedProject(id)
    const project = { ...saved.project, name: trimmed, updatedAt: new Date().toISOString() }
    await saveProject(project, projectInfo(project, saved.info), activeId === id)
    await refresh()
  }
  const duplicate = async (id: string) => {
    const saved = await loadSavedProject(id), now = new Date().toISOString()
    const project = { ...saved.project, name: `${saved.info.name.slice(0, 111)} — копия`, updatedAt: now }
    await saveProject(project, projectInfo(project, { ...saved.info, id: crypto.randomUUID(), createdAt: now }), false)
    await refresh()
  }
  const remove = async (id: string) => { await deleteProject(id, activeId === id); await refresh() }
  const projectsWithPreviews = projects.map((project) => {
    const preview = previews[project.id]
    return preview?.updatedAt === project.updatedAt ? preview : project
  })
  return <div className="projects-page" id="top">
    <SiteHeader/>
    <ProjectLibrary projects={projectsWithPreviews} activeId={activeId} loading={loading} refresh={refresh} open={open} create={create} rename={rename} duplicate={duplicate} remove={remove}/>
    <SiteFooter/>
  </div>
}
