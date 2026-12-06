import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Copy, X } from 'lucide-react'
import { BrandLogo } from '../../../components/BrandLogo'
import type { ChartExportOptions } from '../../chart-export/chartExport'
import { ProjectActions } from '../../projects/ProjectActions'
import './EditorMenus.css'

interface Props {
  projectName: string
  projectMeta: string
  canExport: boolean
  canSave: boolean
  busy: boolean
  saveStatus: string
  onSaveProject(): void
  onOpenProject(file: File): void
  onProjectLibrary(): void
  onNewProject(): void
  onExportSvg(options: ChartExportOptions): void
  onExportPng(options: ChartExportOptions): void
  onCopyImage(options: ChartExportOptions): Promise<void>
}

export function EditorHeader({ projectName, projectMeta, canExport, canSave, busy, saveStatus, onSaveProject, onOpenProject, onProjectLibrary, onNewProject, onExportSvg, onExportPng, onCopyImage }: Props) {
  const [filename, setFilename] = useState('chart')
  const [scale, setScale] = useState(2)
  const options = { filename, scale }
  const [copying, setCopying] = useState(false)
  const [copyStatus, setCopyStatus] = useState('')
  const copy = async () => {
    setCopyStatus('')
    setCopying(true)
    try {
      await onCopyImage(options)
      setCopyStatus('График скопирован в буфер обмена.')
    } catch (cause) {
      setCopyStatus(cause instanceof Error ? cause.message : 'Не удалось скопировать график. Скачайте PNG.')
    } finally {
      setCopying(false)
    }
  }
  return <header className="topbar data-settings">
    <div className="editor-nav"><Link className="close-editor" to="/" aria-label="Выйти из редактора" title="Выйти из редактора"><X size={18}/></Link><Link className="brand" to="/" aria-label="виииз — главная"><BrandLogo decorative/></Link></div>
    <div className="project-name"><span className="status-dot" /><span><strong>{projectName}</strong><small>{projectMeta}</small></span></div>
    <div className="export-actions"><ProjectActions canSave={canSave} busy={busy} status={saveStatus} onSave={onSaveProject} onOpen={onOpenProject} onLibrary={onProjectLibrary} onNew={onNewProject}/>{canExport && <details name="editor-header-action" className="export-menu editor-menu" onToggle={(event) => { if (!event.currentTarget.open) setCopyStatus('') }}><summary className="button primary">Экспорт</summary><div className="editor-menu-panel export-menu-panel data-settings"><label>Имя файла<input value={filename} onChange={(event) => setFilename(event.target.value.replace(/[\\/:*?"<>|]/g, '-'))}/></label><label>Масштаб экспорта<select value={scale} onChange={(event) => setScale(Number(event.target.value))}><option value="1">1×</option><option value="2">2×</option><option value="3">3×</option><option value="4">4×</option></select></label><div><button className="button subtle" onClick={() => onExportSvg(options)}>Скачать SVG</button><button className="button primary" onClick={() => onExportPng(options)}>Скачать PNG</button></div><button type="button" className="button export-copy" disabled={copying} onClick={() => void copy()}><Copy size={14} aria-hidden="true"/>{copying ? 'Копируем…' : 'Копировать как изображение'}</button><small role="status" className="export-copy-status">{copyStatus}</small></div></details>}</div>
  </header>
}
